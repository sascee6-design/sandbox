use bevy::{
    app::PluginGroup,
    log::LogPlugin,
    prelude::*,
    window::PresentMode,
};

#[repr(C, align(64))]
struct Daylight {
    red: f32,
    green: f32,
    blue: f32,
    alpha: f32,
    keys: [u8; 256],
}

impl Daylight {
    const fn new() -> Self {
        Self {
            red: 0.012,
            green: 0.016,
            blue: 0.029,
            alpha: 1.0,
            keys: [0; 256],
        }
    }
}

#[inline(always)]
fn keyboard_state(keys: &ButtonInput<KeyCode>, out: &mut Daylight) {
    out.keys.fill(0);
    for key in keys.get_pressed() {
        let code = *key as usize;
        unsafe { *out.keys.get_unchecked_mut(code & 255) = 1 };
    }
    let left = keys.pressed(KeyCode::KeyA) || keys.pressed(KeyCode::ArrowLeft);
    let right = keys.pressed(KeyCode::KeyD) || keys.pressed(KeyCode::ArrowRight);
    let up = keys.pressed(KeyCode::KeyW) || keys.pressed(KeyCode::ArrowUp);
    let down = keys.pressed(KeyCode::KeyS) || keys.pressed(KeyCode::ArrowDown);
    let axis_x = (right as u8 as f32) - (left as u8 as f32);
    let axis_y = (up as u8 as f32) - (down as u8 as f32);
    out.red = 0.012 + axis_x.abs() * 0.055;
    out.green = 0.016 + axis_y.abs() * 0.07;
    out.blue = 0.029 + (axis_x.abs() + axis_y.abs()).min(1.0) * 0.08;
}

#[inline(always)]
fn spawn_camera(mut commands: Commands) {
    commands.spawn(Camera2d);
}

#[inline(always)]
fn frame(
    time: Res<Time>,
    keys: Res<ButtonInput<KeyCode>>,
    mut daylight: Local<Daylight>,
    mut clear: ResMut<ClearColor>,
) {
    keyboard_state(&keys, &mut daylight);
    let pulse = (time.elapsed_secs() * 0.35).sin() * 0.004;
    clear.0 = Color::srgba(
        daylight.red + pulse,
        daylight.green + pulse,
        daylight.blue + pulse,
        daylight.alpha,
    );
}

#[bevy_main]
pub fn main() {
    let window = Window {
        title: String::from("Arxumbra Daylight"),
        present_mode: PresentMode::AutoVsync,
        ..Default::default()
    };
    App::new()
        .insert_resource(ClearColor(Color::BLACK))
        .add_plugins(
            DefaultPlugins
                .build()
                .disable::<LogPlugin>()
                .set(WindowPlugin {
                    primary_window: Some(window),
                    ..Default::default()
                }),
        )
        .add_systems(Startup, spawn_camera)
        .add_systems(Update, frame)
        .run();
}
