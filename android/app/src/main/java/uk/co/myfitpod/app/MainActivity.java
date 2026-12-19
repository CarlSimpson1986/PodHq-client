package uk.co.myfitpod.app;

import android.webkit.CookieManager;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    // Android only saves cookies to disk every 30 seconds or so. Without
    // this, turning on app lock (or signing in) and closing the app
    // straight away loses it (seen on the emulator, 2026-12-19).
    @Override
    public void onPause() {
        super.onPause();
        CookieManager.getInstance().flush();
    }
}
