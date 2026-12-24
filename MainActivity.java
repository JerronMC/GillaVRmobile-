package com.jerron.gillavr;
import android.app.Activity;
import java.net.*;
import java.util.*;
import java.util.concurrent.*;
import android.hardware.*;
import android.view.KeyEvent;
import android.os.Bundle;
import android.view.View;
import android.webkit.*;

public class MainActivity extends Activity implements SensorEventListener {
    private final float[] q = {1, 0, 0, 0};
    private SensorManager sm;
    private Sensor sensor;
    // hand link: the second phone sends hand points to the VR phone over local Wi-Fi (UDP)
    private static final int PORT = 48765;
    private DatagramSocket sock;
    private volatile String packet = "";
    private volatile long ackAt;
    private int pin;
    private final ExecutorService net = Executors.newSingleThreadExecutor();
    private synchronized void open(int port) throws Exception {
        if (sock != null) return;
        final DatagramSocket s = sock = new DatagramSocket(port);
        new Thread(() -> {
            byte[] buf = new byte[4096];
            while (true) try {
                DatagramPacket d = new DatagramPacket(buf, buf.length);
                s.receive(d);
                String m = new String(d.getData(), 0, d.getLength(), "UTF-8");
                if (m.equals("ok")) ackAt = System.currentTimeMillis();
                else if (port == PORT && m.startsWith(pin + "|")) {
                    packet = m.substring(m.indexOf('|') + 1);
                    s.send(new DatagramPacket("ok".getBytes(), 2, d.getSocketAddress()));
                }
            } catch (Exception e) { return; }
        }).start();
    }
    private Inet4Address lan() throws Exception {
        for (NetworkInterface n : Collections.list(NetworkInterface.getNetworkInterfaces())) {
            if (!n.isUp() || !n.getName().matches("(wlan|ap|swlan|softap).*")) continue;
            for (InetAddress a : Collections.list(n.getInetAddresses()))
                if (a instanceof Inet4Address && a.isSiteLocalAddress()) return (Inet4Address) a;
        }
        return null;
    }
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
            @JavascriptInterface public String host() {
                try {
                    Inet4Address a = lan();
                    if (a == null) return "";
                    open(PORT);
                    if (pin == 0) pin = 10 + new Random().nextInt(90);
                    long ip = 0;
                    for (byte b : a.getAddress()) ip = ip * 256 + (b & 255);
                    return Long.toString(ip * 100 + pin, 36).toUpperCase();
                } catch (Exception e) { return ""; }
            }
            @JavascriptInterface public String read() { String p = packet; packet = ""; return p; }
            @JavascriptInterface public void send(String code, String data) {
                net.execute(() -> {
                    try {
                        long n = Long.parseLong(code.trim(), 36), ip = n / 100;
                        byte[] to = {(byte) (ip >> 24), (byte) (ip >> 16), (byte) (ip >> 8), (byte) ip};
                        byte[] m = (n % 100 + "|" + data).getBytes("UTF-8");
                        open(0);
                        sock.send(new DatagramPacket(m, m.length, InetAddress.getByAddress(to), PORT));
                    } catch (Exception e) { }
                });
            }
            @JavascriptInterface public boolean acked() { return System.currentTimeMillis() - ackAt < 2000; }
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
