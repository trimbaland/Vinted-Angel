package app.vintedangel;

import android.content.Context;
import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;

/** Small named files. The hunt writes "state" and "status"; the screen writes "settings", "hidden" and "saved". */
final class Store {
    static synchronized String load(Context c, String key) {
        try { return new String(Files.readAllBytes(file(c, key).toPath()), StandardCharsets.UTF_8); }
        catch (Exception e) { return ""; }
    }

    static synchronized void save(Context c, String key, String value) {
        File tmp = new File(c.getFilesDir(), key + ".tmp");
        try (FileOutputStream out = new FileOutputStream(tmp)) { out.write(value.getBytes(StandardCharsets.UTF_8)); }
        catch (Exception e) { return; }
        tmp.renameTo(file(c, key)); // Swapped in whole, so being killed halfway never leaves a broken file.
    }

    private static File file(Context c, String key) {
        if (!key.matches("[a-z]+")) throw new IllegalArgumentException(key);
        return new File(c.getFilesDir(), key + ".json");
    }
}
