package com.lifelog.app;

import android.content.ContentResolver;
import android.content.ContentUris;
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

@CapacitorPlugin(name = "MediaStoreBackup")
public class MediaStoreBackupPlugin extends Plugin {

    @PluginMethod
    public void saveFile(PluginCall call) {
        String filename = call.getString("filename");
        String content = call.getString("content", "");
        String subfolder = call.getString("subfolder", "LifeLog");
        String prunePrefix = call.getString("prunePrefix", "LifeLog-AutoBackup-");
        int maxRetained = call.getInt("maxRetained", 7);

        if (filename == null || filename.trim().isEmpty()) {
            JSObject err = new JSObject();
            err.put("success", false);
            err.put("error", "Missing filename");
            call.resolve(err);
            return;
        }

        String safeName = new File(filename).getName();
        byte[] bytes = (content != null ? content : "").getBytes(StandardCharsets.UTF_8);

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                String savedPath = saveViaMediaStore(safeName, bytes, subfolder, prunePrefix, maxRetained);
                JSObject ret = new JSObject();
                ret.put("success", true);
                ret.put("path", savedPath);
                call.resolve(ret);
            } else {
                String savedPath = saveLegacyExternal(safeName, bytes, subfolder, prunePrefix, maxRetained);
                JSObject ret = new JSObject();
                ret.put("success", true);
                ret.put("path", savedPath);
                call.resolve(ret);
            }
        } catch (Exception e) {
            JSObject err = new JSObject();
            err.put("success", false);
            err.put("error", e.getMessage() != null ? e.getMessage() : e.toString());
            call.resolve(err);
        }
    }

    private String saveViaMediaStore(
            String filename,
            byte[] bytes,
            String subfolder,
            String prunePrefix,
            int maxRetained
    ) throws Exception {
        ContentResolver resolver = getContext().getContentResolver();
        String relPath = Environment.DIRECTORY_DOWNLOADS + "/" + subfolder + "/";
        Uri collection = MediaStore.Downloads.EXTERNAL_CONTENT_URI;
        Uri targetUri = null;

        String selection = MediaStore.Downloads.DISPLAY_NAME + "=? AND " + MediaStore.Downloads.RELATIVE_PATH + "=?";
        String[] selArgs = new String[]{filename, relPath};

        try (Cursor c = resolver.query(collection, new String[]{MediaStore.Downloads._ID}, selection, selArgs, null)) {
            if (c != null && c.moveToFirst()) {
                long id = c.getLong(0);
                targetUri = ContentUris.withAppendedId(collection, id);
            }
        }

        if (targetUri != null) {
            ContentValues pending = new ContentValues();
            pending.put(MediaStore.Downloads.IS_PENDING, 1);
            resolver.update(targetUri, pending, null, null);
        } else {
            ContentValues values = new ContentValues();
            values.put(MediaStore.Downloads.DISPLAY_NAME, filename);
            values.put(MediaStore.Downloads.MIME_TYPE, filename.endsWith(".json") ? "application/json" : "application/octet-stream");
            values.put(MediaStore.Downloads.RELATIVE_PATH, relPath);
            values.put(MediaStore.Downloads.IS_PENDING, 1);
            targetUri = resolver.insert(collection, values);
        }

        if (targetUri == null) {
            throw new IllegalStateException("Could not create MediaStore Downloads entry");
        }

        try (OutputStream os = resolver.openOutputStream(targetUri, "wt")) {
            if (os == null) throw new IllegalStateException("Could not open MediaStore output stream");
            os.write(bytes);
            os.flush();
        }

        ContentValues publish = new ContentValues();
        publish.put(MediaStore.Downloads.IS_PENDING, 0);
        resolver.update(targetUri, publish, null, null);

        // Rolling prune: keep newest maxRetained files matching prunePrefix
        if (maxRetained > 0 && prunePrefix != null && !prunePrefix.isEmpty()) {
            String pSel = MediaStore.Downloads.DISPLAY_NAME + " LIKE ? AND " + MediaStore.Downloads.RELATIVE_PATH + "=?";
            String[] pArgs = new String[]{prunePrefix + "%", relPath};
            List<Uri> matches = new ArrayList<>();
            try (Cursor c = resolver.query(
                    collection,
                    new String[]{MediaStore.Downloads._ID},
                    pSel,
                    pArgs,
                    MediaStore.Downloads.DATE_MODIFIED + " DESC"
            )) {
                if (c != null) {
                    while (c.moveToNext()) {
                        matches.add(ContentUris.withAppendedId(collection, c.getLong(0)));
                    }
                }
            }
            for (int i = maxRetained; i < matches.size(); i++) {
                try {
                    resolver.delete(matches.get(i), null, null);
                } catch (Exception ignored) {}
            }
        }

        return relPath + filename;
    }

    private String saveLegacyExternal(
            String filename,
            byte[] bytes,
            String subfolder,
            String prunePrefix,
            int maxRetained
    ) throws Exception {
        File base = getContext().getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
        if (base == null) base = getContext().getFilesDir();
        File dir = new File(base, subfolder);
        if (!dir.exists()) dir.mkdirs();

        File outFile = new File(dir, filename);
        try (FileOutputStream fos = new FileOutputStream(outFile, false)) {
            fos.write(bytes);
            fos.flush();
        }

        if (maxRetained > 0 && prunePrefix != null && !prunePrefix.isEmpty()) {
            File[] files = dir.listFiles((d, name) -> name.startsWith(prunePrefix));
            if (files != null && files.length > maxRetained) {
                Arrays.sort(files, Comparator.comparingLong(File::lastModified).reversed());
                for (int i = maxRetained; i < files.length; i++) {
                    try { files[i].delete(); } catch (Exception ignored) {}
                }
            }
        }

        return outFile.getAbsolutePath();
    }
}
