package com.xamiy.admin;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(AdminSessionPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
