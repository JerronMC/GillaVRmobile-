package com.jerron.gillavr;
import android.app.Activity;
import android.hardware.*;
import android.view.KeyEvent;
import android.os.Bundle;
import android.view.View;
import android.webkit.*;

public class MainActivity extends Activity implements SensorEventListener {
    private final float[] q = {1, 0, 0, 0};
    private SensorManager sm;
    private Sensor sensor;
    @Override public void onSensorChanged(SensorEvent e) { synchronized (q) { SensorManager.getQuaternionFromVector(q, e.values); } }
    @Override public void onAccuracyChanged(Sensor s, int a) {}
    @Override protected void onResume() { super.onResume(); if (sensor != null) sm.registerListener(this, sensor, SensorManager.SENSOR_DELAY_GAME); }
    @Override protected void onPause() { super.onPause(); sm.unregisterListener(this); }
    @Override public boolean onKeyDown(int code, KeyEvent e) {
        if (code == KeyEvent.KEYCODE_VOLUME_UP) {
            web.evaluateJavascript("window.lensNext && lensNext()", null);
            return true;
        }
        if (code != KeyEvent.KEYCODE_VOLUME_DOWN) return super.onKeyDown(code, e);
        web.evaluateJavascript("window.recenter && recenter()", null);
        return true;
    }
    private static final String HOST = "appassets.androidplatform.net";
    private WebView web;
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().addFlags(128); // keep screen on
        web = new WebView(this);
        setContentView(web);
        sm = (SensorManager) getSystemService(SENSOR_SERVICE);
        for (int t : new int[]{15, 11, 20}) if (sensor == null) sensor = sm.getDefaultSensor(t);
        web.addJavascriptInterface(new Object() {
            @JavascriptInterface public String pose() {
                int r = getWindowManager().getDefaultDisplay().getRotation();
                synchronized (q) { return q[0] + "," + q[1] + "," + q[2] + "," + q[3] + "," + r; }
            }
            @JavascriptInterface public boolean hasSensor() { return sensor != null; }
        }, "Native");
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
