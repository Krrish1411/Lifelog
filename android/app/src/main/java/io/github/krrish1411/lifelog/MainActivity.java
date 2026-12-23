package io.github.krrish1411.lifelog;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(LifeLogStoragePlugin.class);
        registerPlugin(LifeLogBiometricPlugin.class);
        registerPlugin(LifeLogNotifyChannelPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
