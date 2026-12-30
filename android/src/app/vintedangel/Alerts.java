package app.vintedangel;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.net.Uri;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

final class Alerts {
    private static NotificationManager manager(Context c) {
        NotificationManager m = c.getSystemService(NotificationManager.class);
        m.createNotificationChannel(new NotificationChannel("steals", "Steals", NotificationManager.IMPORTANCE_HIGH));
        m.createNotificationChannel(new NotificationChannel("finds", "Other finds", NotificationManager.IMPORTANCE_HIGH));
        m.createNotificationChannel(new NotificationChannel("roundup", "Evening roundup", NotificationManager.IMPORTANCE_DEFAULT));
        m.createNotificationChannel(new NotificationChannel("problems", "Problems", NotificationManager.IMPORTANCE_DEFAULT));
        return m;
    }

    private static PendingIntent app(Context c) {
        return PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
    }

    static Intent listing(String url) {
        Uri u = Uri.parse(url);
        if (!"https".equals(u.getScheme()) || !"www.vinted.co.uk".equals(u.getHost())) throw new IllegalArgumentException(url);
        return new Intent(Intent.ACTION_VIEW, u).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    }

    static void find(Context c, String id, String title, String text, String url, String photo, boolean steal) {
        Notification.Builder b = new Notification.Builder(c, steal ? "steals" : "finds").setSmallIcon(R.drawable.notify).setColor(0xFF1F4D3F)
            .setContentTitle(title).setContentText(text).setAutoCancel(true)
            .setContentIntent(PendingIntent.getActivity(c, id.hashCode(), listing(url), PendingIntent.FLAG_IMMUTABLE))
            .addAction(new Notification.Action.Builder(null, "All photos and why", app(c)).build());
        Bitmap picture = picture(photo);
        if (picture == null) b.setStyle(new Notification.BigTextStyle().bigText(text));
        else b.setLargeIcon(picture).setStyle(new Notification.BigPictureStyle().bigPicture(picture).bigLargeIcon((Bitmap) null).setSummaryText(text));
        manager(c).notify(id, 1, b.build());
    }

    static void roundup(Context c, String title, String lines) {
        Notification.InboxStyle style = new Notification.InboxStyle();
        for (String line : lines.split("\n")) style.addLine(line);
        manager(c).notify("roundup", 3, new Notification.Builder(c, "roundup").setSmallIcon(R.drawable.notify).setColor(0xFF1F4D3F)
            .setContentTitle(title).setContentText(lines.split("\n")[0]).setStyle(style).setAutoCancel(true).setContentIntent(app(c)).build());
    }

    static void stopped(Context c, String why) {
        manager(c).notify("stopped", 2, new Notification.Builder(c, "problems").setSmallIcon(R.drawable.notify)
            .setContentTitle("Vinted Angel has stopped").setContentText(why).setStyle(new Notification.BigTextStyle().bigText(why))
            .setAutoCancel(true).setContentIntent(app(c)).build());
    }

    private static Bitmap picture(String url) {
        try {
            Uri u = Uri.parse(url);
            if (!"https".equals(u.getScheme()) || !u.getHost().endsWith(".vinted.net")) return null;
            HttpURLConnection h = (HttpURLConnection) new URL(url).openConnection();
            h.setConnectTimeout(15000);
            h.setReadTimeout(15000);
            try (InputStream in = h.getInputStream()) { return BitmapFactory.decodeStream(in); }
        } catch (Exception e) { return null; } // An alert without its picture still beats no alert.
    }
}
