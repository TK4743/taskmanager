/*
 * Copyright 2020 Google Inc.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *      http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
package com.vsbec.itvault;

import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ActivityInfo;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;

import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class LauncherActivity
        extends com.google.androidbrowserhelper.trusted.LauncherActivity {

    private static final String[] PRODUCTION_NODES = new String[] {
        "https://it-taskmanager.vercel.app",
        "https://taskmanagervsbec.vercel.app"
    };
    private static final String LB_PREFS = "itvault_twa_lb";
    private static final String KEY_LAST_INDEX = "last_index";
    private static final String KEY_UNHEALTHY_PREFIX = "unhealthy_until_";
    private static final long COOLDOWN_MS = 120_000L;
    private static final int HEALTH_TIMEOUT_MS = 2_500;
    private static final ExecutorService HEALTH_EXECUTOR = Executors.newSingleThreadExecutor();

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Setting an orientation crashes the app due to the transparent background on Android 8.0
        // Oreo and below. We only set the orientation on Oreo and above. This only affects the
        // splash screen and Chrome will still respect the orientation.
        // See https://github.com/GoogleChromeLabs/bubblewrap/issues/496 for details.
        if (Build.VERSION.SDK_INT > Build.VERSION_CODES.O) {
            setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_USER_PORTRAIT);
        } else {
            setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
        }

        probeNodesInBackground();
    }

    private int selectHealthyNodeIndex() {
        SharedPreferences prefs = getSharedPreferences(LB_PREFS, MODE_PRIVATE);
        long now = System.currentTimeMillis();
        int lastIndex = prefs.getInt(KEY_LAST_INDEX, -1);

        int chosen = -1;
        for (int offset = 1; offset <= PRODUCTION_NODES.length; offset++) {
            int candidate = (Math.max(-1, lastIndex) + offset) % PRODUCTION_NODES.length;
            long unhealthyUntil = prefs.getLong(KEY_UNHEALTHY_PREFIX + candidate, 0L);
            if (unhealthyUntil <= now) {
                chosen = candidate;
                break;
            }
        }

        if (chosen == -1) {
            chosen = (Math.max(-1, lastIndex) + 1) % PRODUCTION_NODES.length;
        }

        prefs.edit().putInt(KEY_LAST_INDEX, chosen).apply();
        return chosen;
    }

    private boolean isNodeHealthy(int index) {
        SharedPreferences prefs = getSharedPreferences(LB_PREFS, MODE_PRIVATE);
        return prefs.getLong(KEY_UNHEALTHY_PREFIX + index, 0L) <= System.currentTimeMillis();
    }

    private void probeNodesInBackground() {
        final SharedPreferences prefs = getSharedPreferences(LB_PREFS, MODE_PRIVATE);
        HEALTH_EXECUTOR.execute(new Runnable() {
            @Override
            public void run() {
                for (int i = 0; i < PRODUCTION_NODES.length; i++) {
                    HttpURLConnection conn = null;
                    boolean healthy = false;
                    try {
                        URL url = new URL(PRODUCTION_NODES[i] + "/api/health");
                        conn = (HttpURLConnection) url.openConnection();
                        conn.setRequestMethod("GET");
                        conn.setConnectTimeout(HEALTH_TIMEOUT_MS);
                        conn.setReadTimeout(HEALTH_TIMEOUT_MS);
                        int code = conn.getResponseCode();
                        healthy = code >= 200 && code < 500 && code != 429;
                    } catch (Exception ignored) {
                        healthy = false;
                    } finally {
                        if (conn != null) {
                            conn.disconnect();
                        }
                    }

                    SharedPreferences.Editor editor = prefs.edit();
                    if (healthy) {
                        editor.putLong(KEY_UNHEALTHY_PREFIX + i, 0L);
                    } else {
                        editor.putLong(KEY_UNHEALTHY_PREFIX + i, System.currentTimeMillis() + COOLDOWN_MS);
                    }
                    editor.apply();
                }
            }
        });
    }

    @Override
    protected Uri getLaunchingUrl() {
        Uri superUri = super.getLaunchingUrl();
        Intent intent = getIntent();
        if (intent != null && Intent.ACTION_VIEW.equals(intent.getAction()) && intent.getData() != null) {
            String host = superUri != null && superUri.getHost() != null ? superUri.getHost() : "";
            for (int i = 0; i < PRODUCTION_NODES.length; i++) {
                Uri nodeUri = Uri.parse(PRODUCTION_NODES[i]);
                if (host.equalsIgnoreCase(nodeUri.getHost()) && isNodeHealthy(i)) {
                    return superUri;
                }
            }
        }

        int selectedIndex = selectHealthyNodeIndex();
        String base = PRODUCTION_NODES[selectedIndex];
        if (superUri != null && superUri.getPath() != null && !superUri.getPath().isEmpty() && !"/".equals(superUri.getPath())) {
            Uri baseUri = Uri.parse(base);
            return superUri.buildUpon()
                    .scheme(baseUri.getScheme())
                    .authority(baseUri.getAuthority())
                    .build();
        }
        return Uri.parse(base + "/");
    }
}
