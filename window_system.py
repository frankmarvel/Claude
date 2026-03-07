"""
A simulated desktop window system built with Python + Tkinter.

Features:
- Multiple draggable, resizable windows on a canvas desktop
- Title bars with Minimize / Maximize / Close buttons
- Taskbar at the bottom showing all open windows
- Built-in apps: Notepad and Calculator
- Window focus / z-order management
"""

import tkinter as tk
from tkinter import font as tkfont
import math

# ──────────────────────────────────────────────
# Theme constants
# ──────────────────────────────────────────────
DESKTOP_BG      = "#1e1e2e"
TASKBAR_BG      = "#181825"
TASKBAR_H       = 44
WIN_BORDER      = 2
TITLE_H         = 30
TITLE_BG_ACTIVE = "#7c3aed"
TITLE_BG_IDLE   = "#313244"
TITLE_FG        = "#ffffff"
WIN_BG          = "#24273a"
WIN_BORDER_COL  = "#45475a"
BTN_CLOSE       = "#f38ba8"
BTN_MIN         = "#a6e3a1"
BTN_MAX         = "#fab387"
BTN_R           = 7          # button circle radius
RESIZE_GRIP     = 12


# ──────────────────────────────────────────────
# Window class
# ──────────────────────────────────────────────
class Window:
    """A single simulated window living on the desktop canvas."""

    _id_counter = 0

    def __init__(self, manager, title, width=400, height=300, x=60, y=60):
        Window._id_counter += 1
        self.wid      = Window._id_counter
        self.manager  = manager
        self.canvas   = manager.canvas
        self.title    = title
        self.x        = x
        self.y        = y
        self.w        = width
        self.h        = height
        self.minimized  = False
        self.maximized  = False
        self._prev_geom = None   # saved geometry before maximize
        self._active    = False

        # Tkinter embedded widget area (Frame placed over canvas)
        self.frame = tk.Frame(self.canvas, bg=WIN_BG,
                              highlightthickness=WIN_BORDER,
                              highlightbackground=WIN_BORDER_COL)
        self.content_frame = tk.Frame(self.frame, bg=WIN_BG)

        # Canvas items for the title bar drawn directly on canvas
        self._title_rect  = None
        self._title_text  = None
        self._btn_close   = None
        self._btn_min     = None
        self._btn_max     = None
        self._resize_grip = None

        self._drag_data   = {}
        self._resize_data = {}

        self._build_title_bar()
        self._place()

    # ── layout ──────────────────────────────
    def _place(self):
        """Position the embedded frame and redraw canvas decorations."""
        if self.minimized:
            self.frame.place_forget()
            self._hide_canvas_items()
            return

        total_h = self.h + TITLE_H
        self.frame.place(x=self.x, y=self.y, width=self.w, height=total_h)
        self.content_frame.place(x=0, y=TITLE_H, width=self.w,
                                 height=self.h)
        self._draw_title_bar()

    def _draw_title_bar(self):
        c = self.canvas
        x, y, w = self.x, self.y, self.w

        bg = TITLE_BG_ACTIVE if self._active else TITLE_BG_IDLE

        # background rect
        if self._title_rect is None:
            self._title_rect = c.create_rectangle(
                x, y, x + w, y + TITLE_H,
                fill=bg, outline="", tags=("titlebar", f"win{self.wid}"))
            c.tag_bind(self._title_rect, "<ButtonPress-1>",   self._on_drag_start)
            c.tag_bind(self._title_rect, "<B1-Motion>",        self._on_drag)
            c.tag_bind(self._title_rect, "<ButtonRelease-1>",  self._on_drag_end)
            c.tag_bind(self._title_rect, "<Double-Button-1>",  self._on_toggle_max)
        else:
            c.coords(self._title_rect, x, y, x + w, y + TITLE_H)
            c.itemconfig(self._title_rect, fill=bg)

        # title text
        tx = x + 12
        ty = y + TITLE_H // 2
        if self._title_text is None:
            self._title_text = c.create_text(
                tx, ty, text=self.title, fill=TITLE_FG,
                font=("Helvetica", 11, "bold"), anchor="w",
                tags=("titlebar", f"win{self.wid}"))
            c.tag_bind(self._title_text, "<ButtonPress-1>",  self._on_drag_start)
            c.tag_bind(self._title_text, "<B1-Motion>",       self._on_drag)
            c.tag_bind(self._title_text, "<ButtonRelease-1>", self._on_drag_end)
            c.tag_bind(self._title_text, "<Double-Button-1>", self._on_toggle_max)
        else:
            c.coords(self._title_text, tx, ty)

        # control buttons  [close] [max] [min]  right-aligned
        bx = x + w - BTN_R - 8
        by = y + TITLE_H // 2
        self._draw_button("close", bx, by, BTN_CLOSE)
        bx -= (BTN_R * 2 + 6)
        self._draw_button("max", bx, by, BTN_MAX)
        bx -= (BTN_R * 2 + 6)
        self._draw_button("min", bx, by, BTN_MIN)

        # resize grip (bottom-right corner, drawn on canvas)
        rx = x + w
        ry = y + TITLE_H + self.h
        if self._resize_grip is None:
            self._resize_grip = c.create_rectangle(
                rx - RESIZE_GRIP, ry - RESIZE_GRIP, rx, ry,
                fill="#4a4e69", outline="", tags=f"win{self.wid}")
            c.tag_bind(self._resize_grip, "<ButtonPress-1>",   self._on_resize_start)
            c.tag_bind(self._resize_grip, "<B1-Motion>",        self._on_resize)
            c.tag_bind(self._resize_grip, "<ButtonRelease-1>",  self._on_resize_end)
        else:
            c.coords(self._resize_grip,
                     rx - RESIZE_GRIP, ry - RESIZE_GRIP, rx, ry)

    def _draw_button(self, kind, cx, cy, color):
        c = self.canvas
        attr = f"_btn_{kind}"
        oval = getattr(self, attr)
        r = BTN_R
        if oval is None:
            oid = c.create_oval(cx - r, cy - r, cx + r, cy + r,
                                fill=color, outline="",
                                tags=(f"win{self.wid}", "btn"))
            setattr(self, attr, oid)
            handler = {"close": self.close,
                       "min":   self.toggle_minimize,
                       "max":   self._on_toggle_max}[kind]
            c.tag_bind(oid, "<ButtonPress-1>", lambda e, h=handler: h())
            c.tag_bind(oid, "<Enter>", lambda e, o=oid: c.itemconfig(o, outline="#ffffff", width=2))
            c.tag_bind(oid, "<Leave>", lambda e, o=oid: c.itemconfig(o, outline="", width=1))
        else:
            c.coords(oval, cx - r, cy - r, cx + r, cy + r)

    def _hide_canvas_items(self):
        for item in [self._title_rect, self._title_text,
                     self._btn_close, self._btn_min, self._btn_max,
                     self._resize_grip]:
            if item:
                self.canvas.itemconfig(item, state="hidden")

    def _show_canvas_items(self):
        for item in [self._title_rect, self._title_text,
                     self._btn_close, self._btn_min, self._btn_max,
                     self._resize_grip]:
            if item:
                self.canvas.itemconfig(item, state="normal")

    # ── focus / z-order ─────────────────────
    def set_active(self, active):
        self._active = active
        if self._title_rect:
            bg = TITLE_BG_ACTIVE if active else TITLE_BG_IDLE
            self.canvas.itemconfig(self._title_rect, fill=bg)
        self.frame.config(
            highlightbackground=TITLE_BG_ACTIVE if active else WIN_BORDER_COL)

    def raise_to_top(self):
        self.canvas.tag_raise(f"win{self.wid}")
        self.frame.lift()

    # ── dragging ────────────────────────────
    def _on_drag_start(self, event):
        self.manager.focus_window(self)
        self._drag_data = {"x": event.x_root, "y": event.y_root,
                           "wx": self.x, "wy": self.y}

    def _on_drag(self, event):
        if self.maximized:
            return
        dx = event.x_root - self._drag_data["x"]
        dy = event.y_root - self._drag_data["y"]
        self.x = max(0, self._drag_data["wx"] + dx)
        self.y = max(0, self._drag_data["wy"] + dy)
        self._place()

    def _on_drag_end(self, event):
        self._drag_data = {}

    # ── resize ──────────────────────────────
    def _on_resize_start(self, event):
        self.manager.focus_window(self)
        self._resize_data = {"x": event.x_root, "y": event.y_root,
                             "w": self.w, "h": self.h}

    def _on_resize(self, event):
        dx = event.x_root - self._resize_data["x"]
        dy = event.y_root - self._resize_data["y"]
        self.w = max(200, self._resize_data["w"] + dx)
        self.h = max(100, self._resize_data["h"] + dy)
        self._place()
        self._on_resize_content()

    def _on_resize_content(self):
        """Subclasses can override to relayout their content."""
        pass

    def _on_resize_end(self, event):
        self._resize_data = {}

    # ── minimize / maximize / close ─────────
    def toggle_minimize(self):
        if self.maximized:
            return
        self.minimized = not self.minimized
        if self.minimized:
            self._hide_canvas_items()
            self.frame.place_forget()
        else:
            self._show_canvas_items()
            self._place()
            self.manager.focus_window(self)
        self.manager.refresh_taskbar()

    def _on_toggle_max(self, event=None):
        if self.minimized:
            return
        if not self.maximized:
            self._prev_geom = (self.x, self.y, self.w, self.h)
            dw = self.canvas.winfo_width()
            dh = self.canvas.winfo_height()
            self.x, self.y, self.w, self.h = 0, 0, dw, dh - TASKBAR_H
        else:
            self.x, self.y, self.w, self.h = self._prev_geom
        self.maximized = not self.maximized
        self._place()
        self._on_resize_content()

    def close(self):
        self._hide_canvas_items()
        for item in [self._title_rect, self._title_text,
                     self._btn_close, self._btn_min, self._btn_max,
                     self._resize_grip]:
            if item:
                self.canvas.delete(item)
        self.frame.destroy()
        self.manager.remove_window(self)


# ──────────────────────────────────────────────
# Built-in apps
# ──────────────────────────────────────────────
class NotepadWindow(Window):
    def __init__(self, manager, **kwargs):
        kwargs.setdefault("title",  "Notepad")
        kwargs.setdefault("width",  500)
        kwargs.setdefault("height", 340)
        super().__init__(manager, **kwargs)
        self._build_content()

    def _build_content(self):
        cf = self.content_frame
        toolbar = tk.Frame(cf, bg="#313244", pady=3)
        toolbar.pack(fill="x")
        for label, tag in [("Bold", "bold"), ("Italic", "italic"), ("Clear", None)]:
            cmd = (lambda t=tag: self._apply_tag(t)) if tag else self._clear_text
            tk.Button(toolbar, text=label, bg="#45475a", fg="#cdd6f4",
                      relief="flat", padx=8, command=cmd).pack(side="left", padx=2)

        self.text = tk.Text(cf, bg="#1e1e2e", fg="#cdd6f4", insertbackground="#cdd6f4",
                            font=("Courier", 12), relief="flat", padx=8, pady=8,
                            undo=True, wrap="word")
        sb = tk.Scrollbar(cf, command=self.text.yview, bg="#313244")
        self.text.config(yscrollcommand=sb.set)
        sb.pack(side="right", fill="y")
        self.text.pack(fill="both", expand=True)
        self.text.insert("1.0", "Hello! Start typing here...\n")

        self.text.tag_config("bold",   font=("Courier", 12, "bold"))
        self.text.tag_config("italic", font=("Courier", 12, "italic"))

    def _apply_tag(self, tag):
        try:
            self.text.tag_add(tag, "sel.first", "sel.last")
        except tk.TclError:
            pass

    def _clear_text(self):
        self.text.delete("1.0", "end")


class CalculatorWindow(Window):
    def __init__(self, manager, **kwargs):
        kwargs.setdefault("title",  "Calculator")
        kwargs.setdefault("width",  260)
        kwargs.setdefault("height", 340)
        super().__init__(manager, **kwargs)
        self._expr = ""
        self._build_content()

    def _build_content(self):
        cf = self.content_frame
        self._display_var = tk.StringVar(value="0")
        disp = tk.Label(cf, textvariable=self._display_var,
                        bg="#1e1e2e", fg="#cdd6f4",
                        font=("Helvetica", 22, "bold"),
                        anchor="e", padx=12, pady=10)
        disp.pack(fill="x")

        btn_frame = tk.Frame(cf, bg=WIN_BG)
        btn_frame.pack(fill="both", expand=True)

        buttons = [
            ("C",  "#f38ba8"), ("±",  "#585b70"), ("%",  "#585b70"), ("÷",  "#7c3aed"),
            ("7",  "#313244"), ("8",  "#313244"), ("9",  "#313244"), ("×",  "#7c3aed"),
            ("4",  "#313244"), ("5",  "#313244"), ("6",  "#313244"), ("−",  "#7c3aed"),
            ("1",  "#313244"), ("2",  "#313244"), ("3",  "#313244"), ("+",  "#7c3aed"),
            ("0",  "#313244"), (".",  "#313244"), ("⌫",  "#585b70"), ("=",  "#7c3aed"),
        ]

        for i, (label, bg) in enumerate(buttons):
            row, col = divmod(i, 4)
            btn = tk.Button(btn_frame, text=label, bg=bg, fg="#ffffff",
                            font=("Helvetica", 14), relief="flat",
                            activebackground="#6d28d9", activeforeground="#ffffff",
                            command=lambda l=label: self._on_btn(l))
            btn.grid(row=row, column=col, sticky="nsew", padx=1, pady=1)

        for r in range(5):
            btn_frame.rowconfigure(r, weight=1)
        for c in range(4):
            btn_frame.columnconfigure(c, weight=1)

    def _on_btn(self, label):
        op_map = {"÷": "/", "×": "*", "−": "-"}
        if label == "C":
            self._expr = ""
            self._display_var.set("0")
        elif label == "⌫":
            self._expr = self._expr[:-1]
            self._display_var.set(self._expr or "0")
        elif label == "=":
            try:
                result = eval(self._expr)                  # noqa: S307
                if isinstance(result, float) and result.is_integer():
                    result = int(result)
                self._display_var.set(str(result))
                self._expr = str(result)
            except Exception:
                self._display_var.set("Error")
                self._expr = ""
        elif label == "±":
            try:
                val = eval(self._expr)                     # noqa: S307
                self._expr = str(-val)
                self._display_var.set(self._expr)
            except Exception:
                pass
        elif label == "%":
            try:
                val = eval(self._expr)                     # noqa: S307
                self._expr = str(val / 100)
                self._display_var.set(self._expr)
            except Exception:
                pass
        else:
            ch = op_map.get(label, label)
            self._expr += ch
            self._display_var.set(self._expr)


class ClockWindow(Window):
    def __init__(self, manager, **kwargs):
        kwargs.setdefault("title",  "Clock")
        kwargs.setdefault("width",  220)
        kwargs.setdefault("height", 220)
        super().__init__(manager, **kwargs)
        self._running = True
        self._build_content()
        self._tick()

    def _build_content(self):
        cf = self.content_frame
        self._clock_canvas = tk.Canvas(cf, bg="#1e1e2e", highlightthickness=0)
        self._clock_canvas.pack(fill="both", expand=True)

    def _tick(self):
        if not self._running:
            return
        import time
        t = time.localtime()
        c = self._clock_canvas
        c.delete("all")
        W = c.winfo_width() or self.w
        H = c.winfo_height() or self.h
        cx, cy, r = W // 2, H // 2, min(W, H) // 2 - 10

        c.create_oval(cx - r, cy - r, cx + r, cy + r,
                      outline="#7c3aed", width=3, fill="#181825")

        for i in range(12):
            a = math.radians(i * 30 - 90)
            x1 = cx + (r - 8) * math.cos(a)
            y1 = cy + (r - 8) * math.sin(a)
            x2 = cx + r * math.cos(a)
            y2 = cy + r * math.sin(a)
            c.create_line(x1, y1, x2, y2, fill="#585b70", width=2)

        def hand(angle_deg, length, color, width):
            a = math.radians(angle_deg - 90)
            c.create_line(cx, cy,
                          cx + length * math.cos(a),
                          cy + length * math.sin(a),
                          fill=color, width=width, capstyle="round")

        sec  = t.tm_sec
        min_ = t.tm_min + sec / 60
        hour = t.tm_hour % 12 + min_ / 60
        hand(hour * 30,      r * 0.5, "#cdd6f4", 4)
        hand(min_ * 6,       r * 0.7, "#cdd6f4", 3)
        hand(sec  * 6,       r * 0.85, "#f38ba8", 2)
        c.create_oval(cx - 4, cy - 4, cx + 4, cy + 4, fill="#7c3aed", outline="")

        self._clock_canvas.after(1000, self._tick)

    def close(self):
        self._running = False
        super().close()


# ──────────────────────────────────────────────
# Window Manager / Desktop
# ──────────────────────────────────────────────
class WindowManager:
    def __init__(self, root):
        self.root    = root
        self.windows = []   # ordered list; last = topmost

        root.title("PyDesktop")
        root.geometry("1024x700")
        root.configure(bg=DESKTOP_BG)
        root.minsize(640, 480)

        # Desktop canvas (fills everything above taskbar)
        self.canvas = tk.Canvas(root, bg=DESKTOP_BG, highlightthickness=0)
        self.canvas.pack(fill="both", expand=True)

        # Taskbar
        self._build_taskbar()

        # Click on bare desktop deactivates all windows
        self.canvas.bind("<ButtonPress-1>", self._on_desktop_click)

        # Draw desktop grid
        self.canvas.bind("<Configure>", self._on_canvas_resize)

    # ── taskbar ────────────────────────────
    def _build_taskbar(self):
        self.taskbar = tk.Frame(self.root, bg=TASKBAR_BG, height=TASKBAR_H)
        self.taskbar.pack(fill="x", side="bottom")
        self.taskbar.pack_propagate(False)

        # Start / launcher button
        launcher = tk.Menubutton(self.taskbar, text="⊞  Apps",
                                 bg="#7c3aed", fg="#ffffff",
                                 font=("Helvetica", 11, "bold"),
                                 relief="flat", padx=12,
                                 activebackground="#6d28d9")
        launcher.pack(side="left", padx=6, pady=6)
        menu = tk.Menu(launcher, tearoff=False, bg="#313244", fg="#cdd6f4",
                       activebackground="#7c3aed", activeforeground="#ffffff",
                       relief="flat")
        menu.add_command(label="📝  Notepad",    command=self.open_notepad)
        menu.add_command(label="🔢  Calculator", command=self.open_calculator)
        menu.add_command(label="🕐  Clock",      command=self.open_clock)
        menu.add_separator()
        menu.add_command(label="❌  Quit",       command=self.root.quit)
        launcher["menu"] = menu

        # Window button strip (updated dynamically)
        self.taskbar_strip = tk.Frame(self.taskbar, bg=TASKBAR_BG)
        self.taskbar_strip.pack(side="left", fill="both", expand=True, padx=4)

    def refresh_taskbar(self):
        for w in self.taskbar_strip.winfo_children():
            w.destroy()
        for win in self.windows:
            label = f"{'_' if win.minimized else ''}{win.title}"
            btn = tk.Button(
                self.taskbar_strip, text=label,
                bg=TITLE_BG_ACTIVE if win._active else TITLE_BG_IDLE,
                fg="#ffffff", relief="flat", padx=10,
                font=("Helvetica", 10),
                command=lambda w=win: self._taskbar_click(w))
            btn.pack(side="left", padx=2, pady=6, ipady=2)

    def _taskbar_click(self, win):
        if win.minimized:
            win.toggle_minimize()
        else:
            self.focus_window(win)

    # ── desktop background ─────────────────
    def _on_canvas_resize(self, event):
        self.canvas.delete("grid")
        w, h = event.width, event.height
        spacing = 60
        for x in range(0, w, spacing):
            self.canvas.create_line(x, 0, x, h, fill="#2a2a3e",
                                    tags="grid", dash=(2, spacing - 2))
        for y in range(0, h, spacing):
            self.canvas.create_line(0, y, w, y, fill="#2a2a3e",
                                    tags="grid", dash=(2, spacing - 2))
        self.canvas.tag_lower("grid")

    def _on_desktop_click(self, event):
        # Deactivate all if click lands on bare canvas
        for win in self.windows:
            win.set_active(False)
        self.refresh_taskbar()

    # ── focus / z-order ────────────────────
    def focus_window(self, win):
        for w in self.windows:
            w.set_active(False)
        win.set_active(True)
        win.raise_to_top()
        # move to end of list (topmost)
        self.windows.remove(win)
        self.windows.append(win)
        self.refresh_taskbar()

    def remove_window(self, win):
        if win in self.windows:
            self.windows.remove(win)
        self.refresh_taskbar()
        if self.windows:
            self.focus_window(self.windows[-1])

    # ── app launchers ──────────────────────
    def _next_pos(self):
        """Cascade new windows."""
        n = len(self.windows)
        return 60 + (n % 6) * 30, 60 + (n % 6) * 30

    def open_notepad(self):
        x, y = self._next_pos()
        w = NotepadWindow(self, x=x, y=y)
        self.windows.append(w)
        self.focus_window(w)

    def open_calculator(self):
        x, y = self._next_pos()
        w = CalculatorWindow(self, x=x, y=y)
        self.windows.append(w)
        self.focus_window(w)

    def open_clock(self):
        x, y = self._next_pos()
        w = ClockWindow(self, x=x, y=y)
        self.windows.append(w)
        self.focus_window(w)


# ──────────────────────────────────────────────
# Entry point
# ──────────────────────────────────────────────
def main():
    root = tk.Tk()
    wm   = WindowManager(root)

    # Open a few windows on startup
    wm.open_clock()
    wm.open_notepad()
    wm.open_calculator()

    root.mainloop()


if __name__ == "__main__":
    main()
