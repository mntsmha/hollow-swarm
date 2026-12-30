package com.hollowswarm.game;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.PermissionRequest;
import android.webkit.SslErrorHandler;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.Toast;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;

import java.util.HashMap;
import java.util.Map;

public class MainActivity extends Activity {

    private static final String GAME_URL = BuildConfig.GAME_URL;
    private static final String GAME_HOST = "mntsmha.github.io";
    private static final long BACK_EXIT_WINDOW_MS = 2000L;
    private static final int BG_CHARCOAL_PURPLE = Color.parseColor("#1A1621");

    private WebView webView;
    private FrameLayout customViewContainer;
    private View loadingOverlay;
    private View offlineOverlay;

    private View customView;
    private WebChromeClient.CustomViewCallback customViewCallback;

    private boolean mainFrameError = false;
    private boolean triedCacheFallback = false;
    private boolean pendingFallback = false;
    private long lastBackPressAt = 0L;
    private Toast exitToast;
    private Object backInvokedCallback;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // Keep screen awake during gameplay
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            getWindow().setDecorFitsSystemWindows(false);
        }

        setContentView(R.layout.activity_main);
        applyImmersiveMode();

        webView = findViewById(R.id.game_webview);
        customViewContainer = findViewById(R.id.custom_view_container);
        loadingOverlay = findViewById(R.id.loading_overlay);
        offlineOverlay = findViewById(R.id.offline_overlay);

        Button retryButton = findViewById(R.id.btn_retry);
        retryButton.setOnClickListener(v -> loadGame());

        setupSystemBarReapplyListeners();
        setupBackNavigation();
        configureWebView();
        loadGame();
    }

    @SuppressLint("SetJavaScriptEnabled")
    @SuppressWarnings("deprecation")
    private void configureWebView() {
        webView.setBackgroundColor(BG_CHARCOAL_PURPLE);
        webView.setLayerType(View.LAYER_TYPE_HARDWARE, null);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        webView.setScrollBarStyle(View.SCROLLBARS_INSIDE_OVERLAY);
        webView.setHapticFeedbackEnabled(false);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setTextZoom(100);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);

        CookieManager cookieManager = CookieManager.getInstance();
        cookieManager.setAcceptCookie(true);
        cookieManager.setAcceptThirdPartyCookies(webView, true);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri == null) {
                    return false;
                }
                String scheme = uri.getScheme();
                String host = uri.getHost();
                if (("https".equalsIgnoreCase(scheme) || "http".equalsIgnoreCase(scheme))
                        && GAME_HOST.equalsIgnoreCase(host)) {
                    return false;
                }
                if ("https".equalsIgnoreCase(scheme) || "http".equalsIgnoreCase(scheme)) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, uri));
                    } catch (Exception ignored) {
                        // No external browser available
                    }
                    return true;
                }
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                if (pendingFallback) {
                    return;
                }
                loadingOverlay.setVisibility(View.GONE);
                if (!mainFrameError) {
                    offlineOverlay.setVisibility(View.GONE);
                    webView.setVisibility(View.VISIBLE);
                }
                applyImmersiveMode();
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                super.onReceivedError(view, request, error);
                if (request == null || !request.isForMainFrame()) {
                    return;
                }
                handleMainFrameLoadFailure();
            }

            @Override
            public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse errorResponse) {
                super.onReceivedHttpError(view, request, errorResponse);
                if (request == null || !request.isForMainFrame() || errorResponse == null) {
                    return;
                }
                if (errorResponse.getStatusCode() >= 400) {
                    handleMainFrameLoadFailure();
                }
            }

            @Override
            public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError error) {
                handler.cancel();
                triedCacheFallback = true;
                handleMainFrameLoadFailure();
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onShowCustomView(View view, CustomViewCallback callback) {
                if (customView != null) {
                    callback.onCustomViewHidden();
                    return;
                }
                customView = view;
                customViewCallback = callback;
                customViewContainer.removeAllViews();
                customViewContainer.addView(
                        view,
                        new FrameLayout.LayoutParams(
                                ViewGroup.LayoutParams.MATCH_PARENT,
                                ViewGroup.LayoutParams.MATCH_PARENT
                        )
                );
                customViewContainer.setVisibility(View.VISIBLE);
                applyImmersiveMode();
            }

            @Override
            public void onHideCustomView() {
                if (customView == null) {
                    return;
                }
                customViewContainer.setVisibility(View.GONE);
                customViewContainer.removeAllViews();
                customView = null;
                if (customViewCallback != null) {
                    customViewCallback.onCustomViewHidden();
                    customViewCallback = null;
                }
                applyImmersiveMode();
            }

            @Override
            public void onPermissionRequest(PermissionRequest request) {
                // WebRTC DataChannels (PeerJS co-op) work without camera/microphone permissions.
                // Deny hardware capture requests since this app intentionally declares only network permissions.
                request.deny();
            }
        });
    }

    private void loadGame() {
        mainFrameError = false;
        triedCacheFallback = false;
        pendingFallback = false;
        offlineOverlay.setVisibility(View.GONE);
        loadingOverlay.setVisibility(View.VISIBLE);

        WebSettings settings = webView.getSettings();
        if (isNetworkAvailable()) {
            // Always fetch the freshest version directly from GitHub Pages when online
            settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
            Map<String, String> headers = new HashMap<>();
            headers.put("Cache-Control", "no-cache");
            headers.put("Pragma", "no-cache");
            webView.loadUrl(GAME_URL, headers);
        } else {
            // Offline: try playing from cached WebView copy first, else show Arabic retry screen
            triedCacheFallback = true;
            settings.setCacheMode(WebSettings.LOAD_CACHE_ONLY);
            webView.loadUrl(GAME_URL);
        }
    }

    private void handleMainFrameLoadFailure() {
        if (!triedCacheFallback) {
            // Network appeared connected (e.g. captive portal / dropped internet) -> try cached copy once
            triedCacheFallback = true;
            pendingFallback = true;
            mainFrameError = false;
            webView.post(() -> {
                if (webView == null) {
                    return;
                }
                pendingFallback = false;
                webView.getSettings().setCacheMode(WebSettings.LOAD_CACHE_ONLY);
                webView.loadUrl(GAME_URL);
            });
            return;
        }
        mainFrameError = true;
        pendingFallback = false;
        loadingOverlay.setVisibility(View.GONE);
        webView.setVisibility(View.INVISIBLE);
        offlineOverlay.setVisibility(View.VISIBLE);
        applyImmersiveMode();
    }

    private boolean isNetworkAvailable() {
        ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
        if (cm == null) {
            return false;
        }
        Network activeNetwork = cm.getActiveNetwork();
        if (activeNetwork == null) {
            return false;
        }
        NetworkCapabilities caps = cm.getNetworkCapabilities(activeNetwork);
        return caps != null && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
    }

    private void setupBackNavigation() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            OnBackInvokedCallback callback = this::handleBackPress;
            backInvokedCallback = callback;
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT,
                    callback
            );
        }
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        handleBackPress();
    }

    private void handleBackPress() {
        if (customView != null) {
            if (customViewCallback != null) {
                customViewCallback.onCustomViewHidden();
            }
            customViewContainer.setVisibility(View.GONE);
            customViewContainer.removeAllViews();
            customView = null;
            customViewCallback = null;
            applyImmersiveMode();
            return;
        }

        long now = SystemClock.elapsedRealtime();
        if (now - lastBackPressAt <= BACK_EXIT_WINDOW_MS) {
            if (exitToast != null) {
                exitToast.cancel();
            }
            finish();
        } else {
            lastBackPressAt = now;
            if (exitToast != null) {
                exitToast.cancel();
            }
            exitToast = Toast.makeText(this, R.string.press_back_again_to_exit, Toast.LENGTH_SHORT);
            exitToast.show();
        }
    }

    private void setupSystemBarReapplyListeners() {
        View decorView = getWindow().getDecorView();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            decorView.setOnApplyWindowInsetsListener((v, insets) -> {
                boolean imeVisible = insets.isVisible(WindowInsets.Type.ime());
                boolean barsVisible = insets.isVisible(WindowInsets.Type.statusBars())
                        || insets.isVisible(WindowInsets.Type.navigationBars());
                if (!imeVisible && barsVisible) {
                    WindowInsetsController controller = getWindow().getInsetsController();
                    if (controller != null) {
                        controller.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                    }
                }
                return v.onApplyWindowInsets(insets);
            });
        } else {
            // Re-hide system bars whenever Android brings them back on API < 30
            decorView.setOnSystemUiVisibilityChangeListener(visibility -> {
                if ((visibility & View.SYSTEM_UI_FLAG_FULLSCREEN) == 0) {
                    applyImmersiveMode();
                }
            });
        }
    }

    private void applyImmersiveMode() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams lp = getWindow().getAttributes();
            int desiredMode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
                    ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
                    : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            if (lp.layoutInDisplayCutoutMode != desiredMode) {
                lp.layoutInDisplayCutoutMode = desiredMode;
                getWindow().setAttributes(lp);
            }
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            WindowInsetsController controller = getWindow().getInsetsController();
            if (controller != null) {
                controller.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                controller.setSystemBarsBehavior(
                        WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                );
            }
        } else {
            @SuppressWarnings("deprecation")
            int flags = View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN;
            getWindow().getDecorView().setSystemUiVisibility(flags);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            applyImmersiveMode();
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) {
            webView.onResume();
            webView.resumeTimers();
        }
        applyImmersiveMode();
    }

    @Override
    protected void onPause() {
        if (webView != null) {
            webView.onPause();
            webView.pauseTimers();
        }
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && backInvokedCallback instanceof OnBackInvokedCallback) {
            getOnBackInvokedDispatcher().unregisterOnBackInvokedCallback((OnBackInvokedCallback) backInvokedCallback);
            backInvokedCallback = null;
        }
        if (exitToast != null) {
            exitToast.cancel();
            exitToast = null;
        }
        if (webView != null) {
            ViewGroup parent = (ViewGroup) webView.getParent();
            if (parent != null) {
                parent.removeView(webView);
            }
            webView.stopLoading();
            webView.setWebChromeClient(null);
            webView.setWebViewClient(null);
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
