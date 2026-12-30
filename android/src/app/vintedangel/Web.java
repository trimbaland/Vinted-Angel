package app.vintedangel;

import android.annotation.SuppressLint;
import android.content.Context;
import android.net.Uri;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Collections;

/** Shows only the pages packed inside the app, at a made-up address that never leaves the phone. */
class Web extends WebViewClient {
    static final String HOME = "https://app.invalid/";
    private static final long PAUSE = 5000;
    private final Context context;
    private final boolean mayFetch;
    private final Runnable crashed;

    private Web(Context c, boolean mayFetch, Runnable crashed) { context = c; this.mayFetch = mayFetch; this.crashed = crashed; }

    @SuppressLint("SetJavaScriptEnabled")
    static WebView open(Context c, String page, Object bridge, boolean mayFetch, Runnable crashed) {
        WebView w = new WebView(c);
        w.getSettings().setJavaScriptEnabled(true);
        w.getSettings().setAllowFileAccess(false);
        w.getSettings().setAllowContentAccess(false);
        w.setWebViewClient(new Web(c.getApplicationContext(), mayFetch, crashed));
        w.addJavascriptInterface(bridge, "phone");
        w.loadUrl(HOME + page);
        return w;
    }

    @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return true; }

    @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { crashed.run(); return true; }

    @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
        Uri u = r.getUrl();
        if (!"app.invalid".equals(u.getHost())) return null; // Photos, which the page's own rules limit to Vinted.
        String path = u.getPath() == null ? "" : u.getPath().substring(1);
        if (path.equals("vinted")) return mayFetch ? vinted(u.getQueryParameter("u")) : reply(403, "Refused", null);
        String type = path.endsWith(".js") ? "text/javascript" : path.endsWith(".css") ? "text/css" : "text/html";
        try { return new WebResourceResponse(type, "utf-8", context.getAssets().open(path)); }
        catch (Exception e) { return reply(404, "Missing", null); }
    }

    /** One plain, signed-out page view, after a pause. No cookies are kept or sent. */
    private static WebResourceResponse vinted(String url) {
        try {
            Uri u = Uri.parse(url);
            if (!"https".equals(u.getScheme()) || !"www.vinted.co.uk".equals(u.getHost())) return reply(400, "Not Vinted", null);
            Thread.sleep(PAUSE);
            HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
            c.setConnectTimeout(20000);
            c.setReadTimeout(30000);
            int code = c.getResponseCode();
            if ((code >= 300 && code < 400) || !"www.vinted.co.uk".equals(c.getURL().getHost())) return reply(421, "Sent elsewhere", null);
            return reply(code, "Answer", code < 400 ? c.getInputStream() : null);
        } catch (Exception e) { return reply(598, "No connection", null); }
    }

    private static WebResourceResponse reply(int code, String why, InputStream body) {
        return new WebResourceResponse("text/plain", "utf-8", code, why, Collections.emptyMap(), body == null ? new ByteArrayInputStream(new byte[0]) : body);
    }
}
