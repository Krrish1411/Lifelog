package io.github.krrish1411.lifelog;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;

@CapacitorPlugin(name = "LifeLogStorage")
public class LifeLogStoragePlugin extends Plugin {
    private static final String SUB_FOLDER = "LifeLogOS";

    private String sanitizeFilename(String name) {
        if (name == null) return null;
        String trimmed = name.trim();
        if (trimmed.isEmpty() || trimmed.contains("/") || trimmed.contains("\\") || trimmed.contains("..")) {
            return null;
        }
        return trimmed;
    }

    @PluginMethod
    public void saveRollingAutoBackup(PluginCall call) {
        String filename = sanitizeFilename(call.getString("filename"));
        String payload = call.getString("payloadText", "");
        String prunePrefix = call.getString("prunePrefix", "LifeLog-AutoBackup-");
        int rawMax = call.getInt("maxRetained", 7);
        int maxRetained = Math.max(5, Math.min(30, rawMax));

        if (filename == null) {
            call.reject("Invalid backup filename.");
            return;
        }

        try {
            byte[] bytes = payload.getBytes(StandardCharsets.UTF_8);
            String relPath = Environment.DIRECTORY_DOWNLOADS + "/" + SUB_FOLDER + "/";
            String mimeType = filename.endsWith(".lifelog") ? "application/octet-stream" : "application/json";
            String resultPath;

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                resultPath = writeViaMediaStore(filename, bytes, mimeType, relPath, true);
                pruneMediaStoreBackups(relPath, prunePrefix, maxRetained);
            } else {
                resultPath = writeLegacyDownload(filename, bytes);
                pruneLegacyBackups(prunePrefix, maxRetained);
            }

            JSObject out = new JSObject();
            out.put("ok", true);
            out.put("path", resultPath);
            call.resolve(out);
        } catch (Exception e) {
            JSObject out = new JSObject();
            out.put("ok", false);
            out.put("error", e.getMessage());
            call.resolve(out);
        }
    }

    @PluginMethod
    public void saveManualFile(PluginCall call) {
        String filename = sanitizeFilename(call.getString("filename"));
        String mimeType = call.getString("mimeType", "application/octet-stream");
        String contentBase64 = call.getString("contentBase64");
        String contentText = call.getString("contentText", "");

        if (filename == null) {
            call.reject("Invalid filename.");
            return;
        }

        try {
            byte[] bytes = contentBase64 != null
                ? android.util.Base64.decode(contentBase64, android.util.Base64.DEFAULT)
                : contentText.getBytes(StandardCharsets.UTF_8);
            String relPath = Environment.DIRECTORY_DOWNLOADS + "/" + SUB_FOLDER + "/";
            String resultPath = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
                ? writeViaMediaStore(filename, bytes, mimeType, relPath, false)
                : writeLegacyDownload(filename, bytes);

            JSObject out = new JSObject();
            out.put("ok", true);
            out.put("path", resultPath);
            call.resolve(out);
        } catch (Exception e) {
            call.reject("Failed to save file: " + e.getMessage());
        }
    }

    private String writeViaMediaStore(String filename, byte[] bytes, String mimeType, String relPath, boolean replaceSameName) throws Exception {
        ContentResolver resolver = getContext().getContentResolver();
        Uri collection = MediaStore.Downloads.EXTERNAL_CONTENT_URI;
        Uri targetUri = null;

        if (replaceSameName) {
            String selection = MediaStore.Downloads.RELATIVE_PATH + "=? AND " + MediaStore.Downloads.DISPLAY_NAME + "=?";
            try (Cursor c = resolver.query(collection, new String[]{MediaStore.Downloads._ID}, selection, new String[]{relPath, filename}, null)) {
                if (c != null && c.moveToFirst()) {
                    long id = c.getLong(0);
                    targetUri = Uri.withAppendedPath(collection, String.valueOf(id));
                }
            }
        }

        if (targetUri == null) {
            ContentValues values = new ContentValues();
            values.put(MediaStore.Downloads.DISPLAY_NAME, filename);
            values.put(MediaStore.Downloads.MIME_TYPE, mimeType);
            values.put(MediaStore.Downloads.RELATIVE_PATH, relPath);
            values.put(MediaStore.Downloads.IS_PENDING, 1);
            targetUri = resolver.insert(collection, values);
            if (targetUri == null) throw new IllegalStateException("MediaStore insert returned null");
        } else {
            ContentValues pending = new ContentValues();
            pending.put(MediaStore.Downloads.IS_PENDING, 1);
            resolver.update(targetUri, pending, null, null);
        }

        try (OutputStream os = resolver.openOutputStream(targetUri, "wt")) {
            if (os == null) throw new IllegalStateException("Unable to open MediaStore output stream");
            os.write(bytes);
            os.flush();
        } finally {
            ContentValues done = new ContentValues();
            done.put(MediaStore.Downloads.IS_PENDING, 0);
            resolver.update(targetUri, done, null, null);
        }

        return relPath + filename;
    }

    private void pruneMediaStoreBackups(String relPath, String prefix, int maxRetained) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return;
        ContentResolver resolver = getContext().getContentResolver();
        Uri collection = MediaStore.Downloads.EXTERNAL_CONTENT_URI;
        String selection = MediaStore.Downloads.RELATIVE_PATH + "=? AND " + MediaStore.Downloads.DISPLAY_NAME + " LIKE ?";
        String[] projection = {MediaStore.Downloads._ID, MediaStore.Downloads.DATE_MODIFIED};
        List<long[]> rows = new ArrayList<>();
        try (Cursor c = resolver.query(collection, projection, selection, new String[]{relPath, prefix + "%"}, MediaStore.Downloads.DATE_MODIFIED + " DESC")) {
            if (c != null) {
                while (c.moveToNext()) {
                    rows.add(new long[]{c.getLong(0), c.getLong(1)});
                }
            }
        }
        for (int i = maxRetained; i < rows.size(); i++) {
            Uri oldUri = Uri.withAppendedPath(collection, String.valueOf(rows.get(i)[0]));
            resolver.delete(oldUri, null, null);
        }
    }

    private File getLegacyDir() throws Exception {
        File base = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
        File dir = new File(base, SUB_FOLDER).getCanonicalFile();
        if (!dir.getPath().startsWith(base.getCanonicalPath())) {
            throw new SecurityException("Invalid backup directory path");
        }
        if (!dir.exists() && !dir.mkdirs()) {
            throw new IllegalStateException("Unable to create Downloads/LifeLogOS folder");
        }
        return dir;
    }

    private String writeLegacyDownload(String filename, byte[] bytes) throws Exception {
        File dir = getLegacyDir();
        File target = new File(dir, filename).getCanonicalFile();
        if (!target.getPath().startsWith(dir.getPath())) {
            throw new SecurityException("Path traversal blocked");
        }
        try (FileOutputStream fos = new FileOutputStream(target, false)) {
            fos.write(bytes);
            fos.flush();
        }
        return target.getAbsolutePath();
    }

    private void pruneLegacyBackups(String prefix, int maxRetained) throws Exception {
        File dir = getLegacyDir();
        File[] files = dir.listFiles((d, name) -> name.startsWith(prefix));
        if (files == null || files.length <= maxRetained) return;
        Arrays.sort(files, Comparator.comparingLong(File::lastModified).reversed());
        for (int i = maxRetained; i < files.length; i++) {
            //noinspection ResultOfMethodCallIgnored
            files[i].delete();
        }
    }
}
