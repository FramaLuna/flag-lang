package flag;

import android.app.Activity;
import android.content.ClipboardManager;
import android.os.Build;
import android.os.CombinedVibration;
import android.os.VibrationEffect;
import android.os.VibratorManager;
import android.text.Editable;
import android.text.InputType;
import android.text.Selection;
import android.text.Spanned;
import android.text.TextWatcher;
import android.view.InputDevice;
import android.view.KeyCharacterMap;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowManager;
import android.view.inputmethod.BaseInputConnection;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputConnection;
import android.view.inputmethod.InputMethodManager;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;

// what Android gives only to Java, for lib/window.flg: an empty view that the keyboard on the screen writes in, the bars of
// the system and the clipboard; and for lib/gamepad.flg, the gamepads
final class Screen extends View implements TextWatcher {
    private boolean writing;
    private boolean whole;
    private String before;
    private static int[] devices = {};
    private static int[] pads = {};

    Screen(Activity activity) {
        super(activity);
        setFocusableInTouchMode(true);
        activity.addContentView(this, new ViewGroup.LayoutParams(1, 1));
        requestFocus();
    }

    // a character, '\n' for Enter or '\b' for Backspace
    static native void typed(int code);

    void keyboard(boolean on) {
        post(() -> {
            writing = on;
            InputMethodManager manager = getContext().getSystemService(InputMethodManager.class);
            manager.restartInput(this);
            if (on)
                manager.showSoftInput(this, 0);
            else
                manager.hideSoftInputFromWindow(getWindowToken(), 0);
        });
    }

    @Override
    public boolean onCheckIsTextEditor() {
        return writing;
    }

    // the keyboard keeps here what it wrote, for its suggestions, and the program gets what changes at the end of it
    @Override
    public InputConnection onCreateInputConnection(EditorInfo info) {
        if (!writing)
            return null;
        info.inputType = InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_MULTI_LINE;
        info.imeOptions = EditorInfo.IME_FLAG_NO_FULLSCREEN | EditorInfo.IME_FLAG_NO_EXTRACT_UI;
        info.initialSelStart = 0;
        info.initialSelEnd = 0;
        InputMethodManager manager = getContext().getSystemService(InputMethodManager.class);
        BaseInputConnection connection = new BaseInputConnection(this, true) {
            @Override
            public boolean endBatchEdit() {
                Editable text = getEditable();
                manager.updateSelection(Screen.this, Selection.getSelectionStart(text), Selection.getSelectionEnd(text), getComposingSpanStart(text), getComposingSpanEnd(text));
                return super.endBatchEdit();
            }

            @Override
            public boolean deleteSurroundingText(int left, int right) {
                for (int k = Selection.getSelectionStart(getEditable()); k < left; k++)
                    typed('\b'); // the program had text there before the keyboard
                return super.deleteSurroundingText(left, right);
            }

            @Override
            public boolean sendKeyEvent(KeyEvent event) {
                if (event.getKeyCode() != KeyEvent.KEYCODE_DEL || Selection.getSelectionStart(getEditable()) <= 0)
                    return super.sendKeyEvent(event);
                return event.getAction() != KeyEvent.ACTION_DOWN || deleteSurroundingTextInCodePoints(1, 0);
            }
        };
        connection.getEditable().setSpan(this, 0, 0, Spanned.SPAN_INCLUSIVE_INCLUSIVE);
        return connection;
    }

    @Override
    public void beforeTextChanged(CharSequence text, int start, int count, int after) {
        before = text.toString();
    }

    @Override
    public void onTextChanged(CharSequence text, int start, int count, int after) {
    }

    @Override
    public void afterTextChanged(Editable text) {
        String now = text.toString();
        int same = 0;
        while (same < before.length() && same < now.length() && before.codePointAt(same) == now.codePointAt(same))
            same += Character.charCount(now.codePointAt(same));
        for (int k = before.codePointCount(same, before.length()); k > 0; k--)
            typed('\b');
        now.substring(same).codePoints().forEach(Screen::typed);
    }

    // without the bars until a swipe from the edge, beside the camera too, and with the light on
    void cover(boolean on) {
        post(() -> {
            whole = on;
            setKeepScreenOn(on);
            setSystemUiVisibility(on ? SYSTEM_UI_FLAG_FULLSCREEN | SYSTEM_UI_FLAG_HIDE_NAVIGATION | SYSTEM_UI_FLAG_IMMERSIVE_STICKY | SYSTEM_UI_FLAG_LAYOUT_STABLE | SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION : 0);
            Window window = ((Activity) getContext()).getWindow();
            WindowManager.LayoutParams layout = window.getAttributes();
            layout.layoutInDisplayCutoutMode = on ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_DEFAULT;
            window.setAttributes(layout);
        });
    }

    // Android shows its bars again with each window that takes the focus
    @Override
    public void onWindowFocusChanged(boolean on) {
        super.onWindowFocusChanged(on);
        if (on && whole)
            cover(true);
    }

    byte[] clipboard() {
        CharSequence text = getContext().getSystemService(ClipboardManager.class).getText();
        return text == null ? new byte[0] : text.toString().getBytes(StandardCharsets.UTF_8);
    }

    void copy(byte[] text) {
        getContext().getSystemService(ClipboardManager.class).setText(new String(text, StandardCharsets.UTF_8));
    }

    // what a key writes, or a number below 32
    int letter(int device, int key, int state) {
        return KeyCharacterMap.load(device).get(key, state);
    }

    // the program asks in each frame, and they seldom change
    static int[] pads() {
        int[] now = InputDevice.getDeviceIds();
        if (!Arrays.equals(now, devices))
            pads = Arrays.stream(now).filter(id -> {
                InputDevice device = InputDevice.getDevice(id);
                return device != null && (device.supportsSource(InputDevice.SOURCE_GAMEPAD) || device.supportsSource(InputDevice.SOURCE_JOYSTICK));
            }).toArray();
        devices = now;
        return pads;
    }

    // a bit for each axis it has
    static int axes(int pad) {
        InputDevice device = InputDevice.getDevice(pad);
        return device == null ? 0 : device.getMotionRanges().stream().mapToInt(range -> 1 << range.getAxis()).reduce(0, (all, one) -> all | one);
    }

    static String name(int pad) {
        InputDevice device = InputDevice.getDevice(pad);
        return device == null ? "" : device.getName();
    }

    // from 0 to 255, the heavy motor and the light one, until the next call. Android 11 turns them together
    static void rumble(int pad, int low, int high) {
        InputDevice device = InputDevice.getDevice(pad);
        if (device == null)
            return;
        if (Build.VERSION.SDK_INT < 31) {
            device.getVibrator().cancel();
            if (low + high > 0)
                device.getVibrator().vibrate(VibrationEffect.createOneShot(Integer.MAX_VALUE, Math.max(low, high)));
            return;
        }
        VibratorManager motors = device.getVibratorManager();
        int[] ids = motors.getVibratorIds();
        CombinedVibration.ParallelCombination both = CombinedVibration.startParallel();
        for (int k = 0; k < ids.length; k++) {
            int strength = ids.length == 1 ? Math.max(low, high) : k == 0 ? low : high;
            if (strength > 0)
                both.addVibrator(ids[k], VibrationEffect.createOneShot(Integer.MAX_VALUE, strength));
        }
        motors.cancel();
        if (ids.length > 0 && low + high > 0)
            motors.vibrate(both.combine());
    }
}
