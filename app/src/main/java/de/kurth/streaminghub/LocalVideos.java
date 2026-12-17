package de.kurth.streaminghub;

import com.hierynomus.msdtyp.AccessMask;
import com.hierynomus.msfscc.FileAttributes;
import com.hierynomus.msfscc.fileinformation.FileIdBothDirectoryInformation;
import com.hierynomus.mssmb2.SMB2CreateDisposition;
import com.hierynomus.mssmb2.SMB2ShareAccess;
import com.hierynomus.security.bc.BCSecurityProvider;
import com.hierynomus.smbj.SMBClient;
import com.hierynomus.smbj.SmbConfig;
import com.hierynomus.smbj.auth.AuthenticationContext;
import com.hierynomus.smbj.connection.Connection;
import com.hierynomus.smbj.session.Session;
import com.hierynomus.smbj.share.DiskShare;
import com.hierynomus.smbj.share.File;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URLDecoder;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.EnumSet;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

/**
 * Zugriff auf einen Video-Ordner im Heimnetz (SMB, z. B. FRITZ!Box-NAS)
 * und ein kleiner lokaler HTTP-Server, der Videos an VLC weiterreicht
 * (http://127.0.0.1:PORT/v?s=FREIGABE&p=PFAD – mit Spulen über Range-Anfragen).
 */
public class LocalVideos {

    private static final String[] VIDEO_EXT = {
            "mp4", "m4v", "mov", "mkv", "avi", "wmv", "webm", "mpg", "mpeg", "mts", "m2ts", "ts", "3gp", "flv"
    };

    private final SMBClient client = new SMBClient(SmbConfig.builder()
            .withTimeout(20, TimeUnit.SECONDS)
            .withSoTimeout(30, TimeUnit.SECONDS)
            .withSecurityProvider(new BCSecurityProvider())
            .build());

    private String host = "", user = "", pass = "";
    private Session session;
    private ServerSocket server;
    private final ExecutorService serverPool = Executors.newCachedThreadPool();

    public synchronized void configure(String host, String user, String pass) {
        if (!host.equals(this.host) || !user.equals(this.user) || !pass.equals(this.pass)) {
            closeSession();
            this.host = host; this.user = user; this.pass = pass;
        }
    }

    private synchronized Session session() throws Exception {
        if (session != null && session.getConnection().isConnected()) return session;
        closeSession();
        Connection c = client.connect(host);
        session = c.authenticate(new AuthenticationContext(user, pass.toCharArray(), null));
        return session;
    }

    private synchronized void closeSession() {
        try { if (session != null) session.getConnection().close(); } catch (Exception ignored) { }
        session = null;
    }

    private DiskShare share(String name) throws Exception {
        try {
            return (DiskShare) session().connectShare(name);
        } catch (Exception e) {
            closeSession(); // einmal neu verbinden
            return (DiskShare) session().connectShare(name);
        }
    }

    private static boolean isVideo(String name) {
        int dot = name.lastIndexOf('.');
        if (dot < 0) return false;
        String ext = name.substring(dot + 1).toLowerCase(Locale.ROOT);
        for (String e : VIDEO_EXT) if (e.equals(ext)) return true;
        return false;
    }

    /** Listet Videos rekursiv (bis maxDepth). Ergebnis: {share, base, items:[{rel, name, size, mtime}]} */
    public JSONObject list(String shareName, String base, int maxDepth) throws Exception {
        DiskShare ds = share(shareName);
        JSONArray items = new JSONArray();
        walk(ds, base.replace('/', '\\'), "", 0, maxDepth, items);
        JSONObject o = new JSONObject();
        o.put("share", shareName);
        o.put("base", base);
        o.put("items", items);
        return o;
    }

    private void walk(DiskShare ds, String base, String rel, int depth, int maxDepth, JSONArray out) throws Exception {
        String dir = rel.isEmpty() ? base : base + "\\" + rel;
        for (FileIdBothDirectoryInformation f : ds.list(dir)) {
            String name = f.getFileName();
            if (name.equals(".") || name.equals("..") || name.startsWith(".")) continue;
            boolean isDir = (f.getFileAttributes() & FileAttributes.FILE_ATTRIBUTE_DIRECTORY.getValue()) != 0;
            String childRel = rel.isEmpty() ? name : rel + "\\" + name;
            if (isDir) {
                if (depth < maxDepth) walk(ds, base, childRel, depth + 1, maxDepth, out);
            } else if (isVideo(name)) {
                JSONObject o = new JSONObject();
                o.put("rel", childRel.replace('\\', '/'));
                o.put("name", name);
                o.put("size", f.getEndOfFile());
                o.put("mtime", f.getLastWriteTime().toEpochMillis());
                out.put(o);
            }
        }
    }

    // ------------------------------------------------------------------ HTTP-Weitergabe an VLC

    public synchronized String streamUrl(String shareName, String fullPath) throws Exception {
        if (server == null || server.isClosed()) startServer();
        return "http://127.0.0.1:" + server.getLocalPort() + "/v?s=" + enc(shareName) + "&p=" + enc(fullPath);
    }

    private static String enc(String s) throws Exception {
        return URLEncoder.encode(s, "UTF-8").replace("+", "%20");
    }

    private void startServer() throws Exception {
        server = new ServerSocket(0, 16, InetAddress.getByName("127.0.0.1"));
        Thread t = new Thread(() -> {
            while (!server.isClosed()) {
                try {
                    final Socket s = server.accept();
                    serverPool.submit(() -> handle(s));
                } catch (Exception e) {
                    if (server.isClosed()) break;
                }
            }
        }, "video-proxy");
        t.setDaemon(true);
        t.start();
    }

    private void handle(Socket sock) {
        try (Socket s = sock) {
            s.setSoTimeout(60000);
            BufferedReader in = new BufferedReader(new InputStreamReader(s.getInputStream(), StandardCharsets.ISO_8859_1));
            String request = in.readLine();
            if (request == null) return;
            String method = request.split(" ")[0];
            String target = request.split(" ")[1];
            long rangeStart = 0, rangeEnd = -1;
            boolean hasRange = false;
            String line;
            while ((line = in.readLine()) != null && !line.isEmpty()) {
                if (line.toLowerCase(Locale.ROOT).startsWith("range:")) {
                    String r = line.substring(6).trim();
                    if (r.startsWith("bytes=")) {
                        String[] p = r.substring(6).split("-", 2);
                        try {
                            if (!p[0].isEmpty()) rangeStart = Long.parseLong(p[0].trim());
                            if (p.length > 1 && !p[1].trim().isEmpty()) rangeEnd = Long.parseLong(p[1].trim());
                            hasRange = true;
                        } catch (NumberFormatException ignored) { }
                    }
                }
            }
            String shareName = null, path = null;
            int q = target.indexOf('?');
            if (q >= 0) {
                for (String kv : target.substring(q + 1).split("&")) {
                    int eq = kv.indexOf('=');
                    if (eq < 0) continue;
                    String k = kv.substring(0, eq), v = URLDecoder.decode(kv.substring(eq + 1), "UTF-8");
                    if (k.equals("s")) shareName = v;
                    if (k.equals("p")) path = v;
                }
            }
            OutputStream out = s.getOutputStream();
            if (shareName == null || path == null) {
                out.write("HTTP/1.1 400 Bad Request\r\nContent-Length: 0\r\n\r\n".getBytes(StandardCharsets.ISO_8859_1));
                return;
            }
            DiskShare ds = share(shareName);
            try (File f = ds.openFile(path.replace('/', '\\'), EnumSet.of(AccessMask.GENERIC_READ), null,
                    SMB2ShareAccess.ALL, SMB2CreateDisposition.FILE_OPEN, null)) {
                long size = f.getFileInformation().getStandardInformation().getEndOfFile();
                if (rangeEnd < 0 || rangeEnd >= size) rangeEnd = size - 1;
                if (rangeStart >= size) {
                    out.write(("HTTP/1.1 416 Range Not Satisfiable\r\nContent-Range: bytes */" + size + "\r\nContent-Length: 0\r\n\r\n")
                            .getBytes(StandardCharsets.ISO_8859_1));
                    return;
                }
                long len = rangeEnd - rangeStart + 1;
                StringBuilder h = new StringBuilder();
                h.append(hasRange ? "HTTP/1.1 206 Partial Content\r\n" : "HTTP/1.1 200 OK\r\n");
                h.append("Content-Type: ").append(mime(path)).append("\r\n");
                h.append("Accept-Ranges: bytes\r\n");
                h.append("Content-Length: ").append(len).append("\r\n");
                if (hasRange) h.append("Content-Range: bytes ").append(rangeStart).append('-').append(rangeEnd).append('/').append(size).append("\r\n");
                h.append("Connection: close\r\n\r\n");
                out.write(h.toString().getBytes(StandardCharsets.ISO_8859_1));
                if (method.equals("HEAD")) return;
                byte[] buf = new byte[256 * 1024];
                long pos = rangeStart;
                while (pos <= rangeEnd) {
                    int want = (int) Math.min(buf.length, rangeEnd - pos + 1);
                    int n = f.read(buf, pos, 0, want);
                    if (n <= 0) break;
                    out.write(buf, 0, n);
                    pos += n;
                }
                out.flush();
            }
        } catch (Exception ignored) {
            // Abbruch durch den Player (z. B. beim Spulen) ist normal
        }
    }

    private static String mime(String path) {
        String p = path.toLowerCase(Locale.ROOT);
        if (p.endsWith(".mkv")) return "video/x-matroska";
        if (p.endsWith(".webm")) return "video/webm";
        if (p.endsWith(".avi")) return "video/x-msvideo";
        if (p.endsWith(".mov")) return "video/quicktime";
        if (p.endsWith(".wmv")) return "video/x-ms-wmv";
        if (p.endsWith(".ts") || p.endsWith(".mts") || p.endsWith(".m2ts")) return "video/mp2t";
        if (p.endsWith(".mpg") || p.endsWith(".mpeg")) return "video/mpeg";
        return "video/mp4";
    }
}
