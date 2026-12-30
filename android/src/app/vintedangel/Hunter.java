package app.vintedangel;

import android.content.Context;
import android.net.ConnectivityManager;
import android.os.Handler;
import android.os.Looper;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;

/** Runs one check (assets/hunt.js) in a web view that is never shown. Everything here runs on the main thread. */
final class Hunter {
    private static final long LONGEST = 8 * 60000;
    private static final Handler main = new Handler(Looper.getMainLooper());
    private static Hunter current;
    static Runnable onChange; // The open screen, if there is one.

    private final Context context;
    private final boolean manual;
    private final Runnable done;
    private final Runnable timeUp = this::end;
    private WebView web;

    private Hunter(Context c, boolean manual, Runnable done) { context = c.getApplicationContext(); this.manual = manual; this.done = done; }

    static boolean busy() { return current != null; }

    static void run(Context c, boolean manual, Runnable done) {
        if (current != null) { done.run(); return; }
        Hunter h = current = new Hunter(c, manual, done);
        main.postDelayed(h.timeUp, LONGEST);
        h.web = Web.open(h.context, "hunt.html", h.new Bridge(), true, h::end);
        h.web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false);
        changed();
    }

    static void cancel() { if (current != null) current.end(); }

    private void end() {
        if (current != this) return;
        current = null;
        main.removeCallbacks(timeUp);
        web.destroy();
        changed();
        done.run();
    }

    private static void changed() { if (onChange != null) onChange.run(); }

    final class Bridge {
        @JavascriptInterface public String load(String key) { return Store.load(context, key); }
        @JavascriptInterface public void save(String key, String value) { Store.save(context, key, value); }
        @JavascriptInterface public boolean manual() { return manual; }
        @JavascriptInterface public boolean metered() { return context.getSystemService(ConnectivityManager.class).isActiveNetworkMetered(); }
        @JavascriptInterface public void alert(String id, String title, String text, String url, String photo, boolean steal) { Alerts.find(context, id, title, text, url, photo, steal); }
        @JavascriptInterface public void roundup(String title, String lines) { Alerts.roundup(context, title, lines); }
        @JavascriptInterface public void stopped(String why) { CheckJob.off(context); Alerts.stopped(context, why); }
        @JavascriptInterface public void finish() { main.post(Hunter.this::end); }
    }
}
