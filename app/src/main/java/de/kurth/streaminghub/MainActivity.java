package de.kurth.streaminghub;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.HashSet;
import java.util.Iterator;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Streaming-Hub: zeigt die Oberfläche (assets/web) in einer WebView und
 * stellt ihr eine kleine Brücke zur Verfügung (Netzwerk, Apps finden und starten).
 */
public class MainActivity extends Activity {

    private WebView web;
    private final ExecutorService pool = Executors.newFixedThreadPool(8);
    private final LocalVideos local = new LocalVideos();

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().getDecorView().setBackgroundColor(Color.rgb(10, 12, 17));

        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(10, 12, 17));
        web.setFocusable(true);
        web.setFocusableInTouchMode(true);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setTextZoom(100);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(true);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);

        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !request.getUrl().toString().startsWith("file:///android_asset/");
            }
        });
        web.addJavascriptInterface(new Bridge(), "HubNative");
        setContentView(web);
        hideSystemUi();
        web.loadUrl("file:///android_asset/web/index.html");
        web.requestFocus();
    }

    private void hideSystemUi() {
        web.setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) {
            hideSystemUi();
            web.requestFocus();
            web.evaluateJavascript("window.hubResume && window.hubResume()", null);
        }
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        if (event.getKeyCode() == KeyEvent.KEYCODE_BACK) {
            if (event.getAction() == KeyEvent.ACTION_UP) {
                web.evaluateJavascript("window.hubBack ? window.hubBack() : false", value -> {
                    if (!"true".equals(value)) moveTaskToBack(true);
                });
            }
            return true;
        }
        return super.dispatchKeyEvent(event);
    }

    @Override
    protected void onDestroy() {
        pool.shutdownNow();
        if (web != null) web.destroy();
        super.onDestroy();
    }

    private static String jsString(String s) {
        return JSONObject.quote(s == null ? "" : s)
                .replace(" ", "\\u2028")
                .replace(" ", "\\u2029");
    }

    /** Wird von JavaScript als window.HubNative aufgerufen. */
    private class Bridge {

        /** Lädt eine URL und ruft danach window.__hubResp(id, status, body) auf. */
        @JavascriptInterface
        public void fetch(final String id, final String url, final String headersJson) {
            pool.submit(() -> {
                int status = 0;
                String body = "";
                HttpURLConnection con = null;
                try {
                    con = (HttpURLConnection) new URL(url).openConnection();
                    con.setConnectTimeout(10000);
                    con.setReadTimeout(20000);
                    con.setInstanceFollowRedirects(true);
                    con.setRequestProperty("User-Agent",
                            "Mozilla/5.0 (Linux; Android 11; AFTKM) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36");
                    if (headersJson != null && !headersJson.isEmpty()) {
                        JSONObject h = new JSONObject(headersJson);
                        Iterator<String> keys = h.keys();
                        while (keys.hasNext()) {
                            String k = keys.next();
                            con.setRequestProperty(k, h.getString(k));
                        }
                    }
                    status = con.getResponseCode();
                    InputStream in = status >= 400 ? con.getErrorStream() : con.getInputStream();
                    if (in != null) {
                        ByteArrayOutputStream out = new ByteArrayOutputStream();
                        byte[] buf = new byte[16384];
                        int n;
                        while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
                        in.close();
                        body = out.toString("UTF-8");
                    }
                } catch (Exception e) {
                    status = 0;
                    body = String.valueOf(e.getMessage());
                } finally {
                    if (con != null) con.disconnect();
                }
                final String js = "window.__hubResp(" + jsString(id) + "," + status + "," + jsString(body) + ")";
                runOnUiThread(() -> { if (web != null) web.evaluateJavascript(js, null); });
            });
        }

        /** Liste der startbaren Apps als JSON: [{pkg, label}] */
        @JavascriptInterface
        public String apps() {
            JSONArray arr = new JSONArray();
            try {
                PackageManager pm = getPackageManager();
                Set<String> seen = new HashSet<>();
                for (String cat : new String[]{Intent.CATEGORY_LEANBACK_LAUNCHER, Intent.CATEGORY_LAUNCHER}) {
                    Intent i = new Intent(Intent.ACTION_MAIN).addCategory(cat);
                    List<ResolveInfo> list = pm.queryIntentActivities(i, 0);
                    for (ResolveInfo ri : list) {
                        String pkg = ri.activityInfo.packageName;
                        if (seen.contains(pkg) || pkg.equals(getPackageName())) continue;
                        seen.add(pkg);
                        JSONObject o = new JSONObject();
                        o.put("pkg", pkg);
                        o.put("label", String.valueOf(ri.loadLabel(pm)));
                        arr.put(o);
                    }
                }
            } catch (Exception ignored) { }
            return arr.toString();
        }

        /** Startet eine App über ihren Paketnamen. */
        @JavascriptInterface
        public boolean launch(String pkg) {
            try {
                PackageManager pm = getPackageManager();
                Intent i = pm.getLeanbackLaunchIntentForPackage(pkg);
                if (i == null) i = pm.getLaunchIntentForPackage(pkg);
                if (i == null) return false;
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(i);
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        /** Öffnet eine URL in einer bestimmten App (z. B. ein YouTube-Video). */
        @JavascriptInterface
        public boolean openUrl(String pkg, String url) {
            try {
                Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                if (pkg != null && !pkg.isEmpty()) i.setPackage(pkg);
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(i);
                return true;
            } catch (ActivityNotFoundException e) {
                return false;
            } catch (Exception e) {
                return false;
            }
        }

        // ---------------------------------------------------------------- Eigene Videos (SMB)

        /** Listet Videos auf einer Freigabe. Antwort über window.__hubResp(id, status, json). */
        @JavascriptInterface
        public void smbList(final String id, final String host, final String user, final String pass,
                            final String share, final String base, final int depth) {
            pool.submit(() -> {
                int status;
                String body;
                try {
                    local.configure(host, user, pass);
                    body = local.list(share, base, depth).toString();
                    status = 200;
                } catch (Exception e) {
                    String msg = String.valueOf(e.getMessage()) + " " + String.valueOf(e.getCause());
                    if (msg.contains("LOGON_FAILURE") || msg.contains("ACCESS_DENIED")) status = 401;
                    else if (msg.contains("BAD_NETWORK_NAME") || msg.contains("NOT_FOUND")) status = 404;
                    else status = 0;
                    body = msg;
                }
                final String js = "window.__hubResp(" + jsString(id) + "," + status + "," + jsString(body) + ")";
                runOnUiThread(() -> { if (web != null) web.evaluateJavascript(js, null); });
            });
        }

        /** Lokale Abspiel-Adresse für ein Video (für VLC). */
        @JavascriptInterface
        public String smbStream(String share, String fullPath) {
            try {
                return local.streamUrl(share, fullPath);
            } catch (Exception e) {
                return "";
            }
        }

        /** Öffnet ein Video in einem Player (pkg leer = Auswahl durch das System). */
        @JavascriptInterface
        public boolean openVideo(String pkg, String url, String title) {
            try {
                Intent i = new Intent(Intent.ACTION_VIEW);
                i.setDataAndType(Uri.parse(url), "video/*");
                if (pkg != null && !pkg.isEmpty()) i.setPackage(pkg);
                if (title != null) i.putExtra("title", title);
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(i);
                return true;
            } catch (Exception e) {
                return false;
            }
        }

        @JavascriptInterface
        public String prefGet(String key) {
            return getSharedPreferences("hub", MODE_PRIVATE).getString(key, "");
        }

        @JavascriptInterface
        public void prefSet(String key, String value) {
            getSharedPreferences("hub", MODE_PRIVATE).edit().putString(key, value).apply();
        }

        @JavascriptInterface
        public String version() {
            try {
                return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
            } catch (Exception e) {
                return "";
            }
        }
    }
}
