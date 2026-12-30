package app.vintedangel;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.NotificationManager;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.provider.Settings;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.FrameLayout;

public final class MainActivity extends Activity {
    private WebView web;
    private String shared = "";

    @Override protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        if (saved == null) takeShared(getIntent());
        FrameLayout root = new FrameLayout(this);
        root.setOnApplyWindowInsetsListener((v, in) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets i = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(i.left, i.top, i.right, i.bottom);
                return WindowInsets.CONSUMED;
            }
            return v.onApplyWindowInsets(in);
        });
        root.setFitsSystemWindows(Build.VERSION.SDK_INT < 30);
        web = Web.open(this, "index.html", new Bridge(), false, this::recreate);
        web.setBackgroundColor(getColor(R.color.bg));
        root.addView(web);
        setContentView(root);
    }

    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); takeShared(i); }

    /** Text sent from another app's Share button. The page picks it up when it next refreshes. */
    private synchronized void takeShared(Intent i) {
        String text = Intent.ACTION_SEND.equals(i.getAction()) ? i.getStringExtra(Intent.EXTRA_TEXT) : null;
        if (text != null) shared = text;
    }

    private synchronized String giveShared() { String text = shared; shared = ""; return text; }

    @Override protected void onResume() { super.onResume(); Hunter.onChange = this::refresh; refresh(); }
    @Override protected void onPause() { Hunter.onChange = null; super.onPause(); }
    @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }
    @Override public void onRequestPermissionsResult(int code, String[] names, int[] answers) { askBattery(); refresh(); }

    @Override public void onBackPressed() {
        web.evaluateJavascript("!!(window.goBack && goBack())", handled -> { if (!"true".equals(handled)) finish(); });
    }

    private void refresh() { web.evaluateJavascript("window.refresh && refresh()", null); }

    private boolean batteryFree() { return getSystemService(PowerManager.class).isIgnoringBatteryOptimizations(getPackageName()); }

    @SuppressLint("BatteryLife")
    private void askBattery() {
        if (!batteryFree()) startActivity(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getPackageName())));
    }

    private void askAlerts() {
        if (Build.VERSION.SDK_INT >= 33 && !alertsOn()) requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, 1);
        else askBattery();
    }

    private boolean alertsOn() { return getSystemService(NotificationManager.class).areNotificationsEnabled(); }

    final class Bridge {
        @JavascriptInterface public String load(String key) { return Store.load(MainActivity.this, key); }
        @JavascriptInterface public void save(String key, String value) {
            if (!key.equals("settings") && !key.equals("hidden") && !key.equals("saved")) throw new IllegalArgumentException(key);
            Store.save(MainActivity.this, key, value);
        }
        @JavascriptInterface public String shared() { return giveShared(); }
        @JavascriptInterface public boolean isOn() { return CheckJob.isOn(MainActivity.this); }
        @JavascriptInterface public boolean isBusy() { return Hunter.busy(); }
        @JavascriptInterface public boolean alertsAllowed() { return alertsOn(); }
        @JavascriptInterface public boolean batteryAllowed() { return batteryFree(); }
        @JavascriptInterface public void turnOn() { runOnUiThread(() -> { CheckJob.on(MainActivity.this); askAlerts(); refresh(); }); }
        @JavascriptInterface public void turnOff() { runOnUiThread(() -> { CheckJob.off(MainActivity.this); Hunter.cancel(); refresh(); }); }
        @JavascriptInterface public void check() { runOnUiThread(() -> Hunter.run(MainActivity.this, true, () -> {})); }
        @JavascriptInterface public void fixBattery() { runOnUiThread(MainActivity.this::askBattery); }
        @JavascriptInterface public void fixAlerts() {
            runOnUiThread(() -> startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName())));
        }
        @JavascriptInterface public void open(String url) { runOnUiThread(() -> startActivity(Alerts.listing(url))); }
        @JavascriptInterface public void copy(String text) {
            runOnUiThread(() -> getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("Question", text)));
        }
    }
}
