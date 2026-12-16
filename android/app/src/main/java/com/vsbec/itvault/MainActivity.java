package com.vsbec.itvault;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.View;
import android.view.Window;
import android.webkit.JavascriptInterface;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {

    private static final String ALERT_CHANNEL_ID = "itvault_alerts";
    private static final String PERM_PREFS = "itvault_perm_prefs";
    private ActivityResultLauncher<String[]> permissionLauncher;

    @SuppressWarnings("deprecation")
    private void applySystemBarAppearance(View rootView, int chromeBg, boolean isNight) {
        Window window = getWindow();
        window.getDecorView().setBackgroundColor(chromeBg);
        window.setStatusBarColor(chromeBg);
        window.setNavigationBarColor(chromeBg);
        if (rootView != null) {
            rootView.setBackgroundColor(chromeBg);
        }
        WindowInsetsControllerCompat controller =
            WindowCompat.getInsetsController(window, window.getDecorView());
        if (controller != null) {
            controller.setAppearanceLightStatusBars(!isNight);
            controller.setAppearanceLightNavigationBars(!isNight);
        }
    }

    private boolean isGranted(String permission) {
        return ContextCompat.checkSelfPermission(this, permission) == PackageManager.PERMISSION_GRANTED;
    }

    private String getStoragePermissionName() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return Manifest.permission.READ_MEDIA_IMAGES;
        }
        return Manifest.permission.READ_EXTERNAL_STORAGE;
    }

    private boolean hasStorageAccess() {
        if (isGranted(getStoragePermissionName())) {
            return true;
        }
        return Build.VERSION.SDK_INT >= 34
            && isGranted("android.permission.READ_MEDIA_VISUAL_USER_SELECTED");
    }

    private boolean hasNotificationAccess() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return isGranted(Manifest.permission.POST_NOTIFICATIONS);
        }
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        return nm != null && nm.areNotificationsEnabled();
    }

    private boolean hasCameraAccess() {
        return isGranted(Manifest.permission.CAMERA);
    }

    private boolean isPermissionAskedBefore(String permission) {
        SharedPreferences prefs = getSharedPreferences(PERM_PREFS, Context.MODE_PRIVATE);
        return prefs.getBoolean("asked_" + permission, false);
    }

    private void markPermissionsAsked(List<String> permissions) {
        SharedPreferences.Editor editor = getSharedPreferences(PERM_PREFS, Context.MODE_PRIVATE).edit();
        for (String perm : permissions) {
            editor.putBoolean("asked_" + perm, true);
        }
        editor.apply();
    }

    private boolean isPermanentlyDenied(String permission) {
        if (isGranted(permission)) return false;
        if (!isPermissionAskedBefore(permission)) return false;
        return !ActivityCompat.shouldShowRequestPermissionRationale(this, permission);
    }

    private boolean isNotificationPermanentlyDenied() {
        if (hasNotificationAccess()) return false;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return isPermanentlyDenied(Manifest.permission.POST_NOTIFICATIONS);
        }
        return true;
    }

    private String buildPermissionsStatusJson() {
        try {
            boolean storage = hasStorageAccess();
            boolean notifications = hasNotificationAccess();
            boolean camera = hasCameraAccess();
            JSONObject obj = new JSONObject();
            obj.put("storage", storage);
            obj.put("notifications", notifications);
            obj.put("camera", camera);
            obj.put("clipboard", true);
            obj.put("allRequiredGranted", storage && notifications);
            obj.put("storagePermanentlyDenied", !storage && isPermanentlyDenied(getStoragePermissionName()));
            obj.put("notificationsPermanentlyDenied", isNotificationPermanentlyDenied());
            obj.put("cameraPermanentlyDenied", !camera && isPermanentlyDenied(Manifest.permission.CAMERA));
            return obj.toString();
        } catch (Exception e) {
            return "{\"storage\":false,\"notifications\":false,\"camera\":false,\"clipboard\":true,\"allRequiredGranted\":false,\"storagePermanentlyDenied\":false,\"notificationsPermanentlyDenied\":false,\"cameraPermanentlyDenied\":false}";
        }
    }

    private void dispatchPermissionUpdateToWeb() {
        final String statusJson = buildPermissionsStatusJson();
        runOnUiThread(() -> {
            if (this.bridge != null && this.bridge.getWebView() != null) {
                String js = "window.dispatchEvent(new CustomEvent('itvault-permissions-updated', { detail: "
                    + statusJson
                    + " }));";
                this.bridge.getWebView().evaluateJavascript(js, null);
            }
        });
    }

    private void ensureNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null && nm.getNotificationChannel(ALERT_CHANNEL_ID) == null) {
                NotificationChannel channel = new NotificationChannel(
                    ALERT_CHANNEL_ID,
                    "IT Vault Academic Alerts",
                    NotificationManager.IMPORTANCE_HIGH
                );
                channel.setDescription("Task deadlines, submission verifications & announcements");
                nm.createNotificationChannel(channel);
            }
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        permissionLauncher = registerForActivityResult(
            new ActivityResultContracts.RequestMultiplePermissions(),
            result -> dispatchPermissionUpdateToWeb()
        );

        super.onCreate(savedInstanceState);
        ensureNotificationChannel();

        final boolean isNight =
            (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK)
                == Configuration.UI_MODE_NIGHT_YES;
        final int initialBg = isNight ? Color.parseColor("#09090B") : Color.parseColor("#FFFFFF");

        final View rootView = findViewById(android.R.id.content);
        applySystemBarAppearance(rootView, initialBg, isNight);

        if (rootView != null) {
            ViewCompat.setOnApplyWindowInsetsListener(rootView, (view, windowInsets) -> {
                Insets sysInsets = windowInsets.getInsets(
                    WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
                );
                Insets imeInsets = windowInsets.getInsets(WindowInsetsCompat.Type.ime());
                int bottom = Math.max(sysInsets.bottom, imeInsets.bottom);
                view.setPadding(sysInsets.left, sysInsets.top, sysInsets.right, bottom);
                return WindowInsetsCompat.CONSUMED;
            });
            ViewCompat.requestApplyInsets(rootView);
        }

        if (this.bridge != null && this.bridge.getWebView() != null) {
            this.bridge.getWebView().addJavascriptInterface(new Object() {
                @JavascriptInterface
                public void setChromeColor(final String hexColor, final boolean darkMode) {
                    runOnUiThread(() -> {
                        try {
                            int parsed = Color.parseColor(hexColor);
                            applySystemBarAppearance(rootView, parsed, darkMode);
                        } catch (IllegalArgumentException ignored) {
                            // Ignore malformed hex inputs
                        }
                    });
                }

                @JavascriptInterface
                public boolean copyText(final String text) {
                    try {
                        ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                        if (cm == null) return false;
                        cm.setPrimaryClip(ClipData.newPlainText("VSBEC IT Vault", text == null ? "" : text));
                        return true;
                    } catch (Exception e) {
                        return false;
                    }
                }

                @JavascriptInterface
                public String getPermissionsStatusJson() {
                    return buildPermissionsStatusJson();
                }

                @JavascriptInterface
                public void requestAllRequiredPermissions() {
                    requestSinglePermission("all");
                }

                @JavascriptInterface
                public void requestSinglePermission(final String targetKey) {
                    final String key = targetKey == null ? "all" : targetKey;
                    final List<String> needed = new ArrayList<>();
                    final boolean askAll = "all".equals(key);

                    if ((askAll || "storage".equals(key)) && !hasStorageAccess()) {
                        needed.add(getStoragePermissionName());
                        if (Build.VERSION.SDK_INT >= 34) {
                            needed.add("android.permission.READ_MEDIA_VISUAL_USER_SELECTED");
                        }
                        if (Build.VERSION.SDK_INT <= Build.VERSION_CODES.Q
                                && !isGranted(Manifest.permission.WRITE_EXTERNAL_STORAGE)) {
                            needed.add(Manifest.permission.WRITE_EXTERNAL_STORAGE);
                        }
                    }
                    if ((askAll || "notifications".equals(key))
                            && Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                            && !isGranted(Manifest.permission.POST_NOTIFICATIONS)) {
                        needed.add(Manifest.permission.POST_NOTIFICATIONS);
                    }
                    if ((askAll || "camera".equals(key)) && !hasCameraAccess()) {
                        needed.add(Manifest.permission.CAMERA);
                    }

                    if (needed.isEmpty()) {
                        dispatchPermissionUpdateToWeb();
                        return;
                    }
                    markPermissionsAsked(needed);
                    runOnUiThread(() -> permissionLauncher.launch(needed.toArray(new String[0])));
                }

                @JavascriptInterface
                public void openAppSettings() {
                    runOnUiThread(() -> {
                        Intent intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                        intent.setData(Uri.fromParts("package", getPackageName(), null));
                        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(intent);
                    });
                }

                @JavascriptInterface
                @SuppressWarnings("deprecation")
                public boolean showLocalNotification(final String title, final String body) {
                    if (!hasNotificationAccess()) return false;
                    try {
                        ensureNotificationChannel();
                        NotificationManager nm =
                            (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
                        if (nm == null) return false;

                        Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                            ? new Notification.Builder(MainActivity.this, ALERT_CHANNEL_ID)
                            : new Notification.Builder(MainActivity.this);

                        builder
                            .setContentTitle(title != null ? title : "VSBEC IT Vault")
                            .setContentText(body != null ? body : "Notifications are active on this device.")
                            .setSmallIcon(R.mipmap.ic_launcher)
                            .setAutoCancel(true);

                        nm.notify((int) (System.currentTimeMillis() & 0x7FFFFFFF), builder.build());
                        return true;
                    } catch (Exception e) {
                        return false;
                    }
                }
            }, "ITVaultNativeChrome");
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        dispatchPermissionUpdateToWeb();
    }
}
