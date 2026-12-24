package com.jerron.gillavr;
import android.app.Activity;
import android.os.Bundle;
import android.view.View;
import android.webkit.*;

public class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private WebView web;
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().addFlags(128); // keep screen on
        web = new WebView(this);
        setContentView(web);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setMediaPlaybackRequiresUserGesture(false);
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onPermissionRequest(PermissionRequest r) { r.grant(r.getResources()); }
        });
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest q) {
                if (!HOST.equals(q.getUrl().getHost())) return null;
                String p = q.getUrl().getPath().substring(1);
                String type = p.endsWith("js") ? "text/javascript" : p.endsWith(".html") ? "text/html"
                        : p.endsWith(".wasm") ? "application/wasm" : "application/octet-stream";
                try { return new WebResourceResponse(type, null, getAssets().open(p)); }
                catch (Exception e) { return null; }
            }
        });
        if (checkSelfPermission("android.permission.CAMERA") == 0) load();
        else requestPermissions(new String[]{"android.permission.CAMERA"}, 1);
    }
    private void load() { web.loadUrl("https://" + HOST + "/index.html"); }
    @Override public void onRequestPermissionsResult(int c, String[] p, int[] r) { load(); }
    @Override public void onWindowFocusChanged(boolean f) {
        super.onWindowFocusChanged(f);
        web.setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
    }
}
