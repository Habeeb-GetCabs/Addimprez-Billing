package com.pixelgraphic.billing;

import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private boolean splashDismissed = false;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final Runnable restoreBarsFailsafe = () -> applySplashImmersive(false);

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        try {
            if (this.bridge != null && this.bridge.getWebView() != null) {
                this.bridge.getWebView().addJavascriptInterface(
                    new SystemBarsBridge(),
                    "AddimprezSystemBars"
                );
            }
        } catch (Throwable ignored) {
            // Continue normally even if the JS bridge cannot be attached.
        }

        if (savedInstanceState == null) {
            applySplashImmersive(true);
            // Failsafe: always restore system bars even if WebView animation fails.
            mainHandler.postDelayed(restoreBarsFailsafe, 4000L);
        } else {
            splashDismissed = true;
        }
    }

    @Override
    protected void onDestroy() {
        mainHandler.removeCallbacks(restoreBarsFailsafe);
        super.onDestroy();
    }

    private void applySplashImmersive(boolean immersive) {
        runOnUiThread(() -> {
            try {
                Window window = getWindow();
                if (window == null) return;
                View decorView = window.getDecorView();
                WindowInsetsControllerCompat controller =
                    WindowCompat.getInsetsController(window, decorView);

                if (immersive && !splashDismissed) {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P &&
                        Build.VERSION.SDK_INT < 35) {
                        WindowManager.LayoutParams lp = window.getAttributes();
                        lp.layoutInDisplayCutoutMode =
                            WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
                        window.setAttributes(lp);
                    }
                    controller.setSystemBarsBehavior(
                        WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                    );
                    controller.setAppearanceLightStatusBars(true);
                    controller.setAppearanceLightNavigationBars(true);
                    controller.hide(WindowInsetsCompat.Type.systemBars());
                } else {
                    splashDismissed = true;
                    mainHandler.removeCallbacks(restoreBarsFailsafe);
                    controller.show(WindowInsetsCompat.Type.systemBars());
                    controller.setAppearanceLightStatusBars(false);
                    controller.setAppearanceLightNavigationBars(false);
                }
            } catch (Throwable ignored) {
                // Keep app usable regardless of Android OEM window behavior.
            }
        });
    }

    private final class SystemBarsBridge {
        @JavascriptInterface
        public void setSplashImmersive(boolean immersive) {
            if (immersive && splashDismissed) {
                return;
            }
            applySplashImmersive(immersive);
        }
    }
}
