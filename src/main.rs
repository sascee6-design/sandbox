use bevy::{prelude::*, window::PresentMode};

#[derive(Resource)]
#[repr(C, align(64))]
struct Daylight {
    rgba: [f32; 4],
}

impl Daylight {
    const fn new() -> Self {
        Self { rgba: [0.012, 0.016, 0.029, 1.0] }
    }
}

#[inline(always)]
fn keyboard_state(keys: &ButtonInput<KeyCode>, out: &mut Daylight) {
    let left = keys.pressed(KeyCode::KeyA) || keys.pressed(KeyCode::ArrowLeft);
    let right = keys.pressed(KeyCode::KeyD) || keys.pressed(KeyCode::ArrowRight);
    let up = keys.pressed(KeyCode::KeyW) || keys.pressed(KeyCode::ArrowUp);
    let down = keys.pressed(KeyCode::KeyS) || keys.pressed(KeyCode::ArrowDown);
    let x = f32::from(right as u8) - f32::from(left as u8);
    let y = f32::from(up as u8) - f32::from(down as u8);
    out.rgba[0] = 0.012 + x.abs() * 0.055;
    out.rgba[1] = 0.016 + y.abs() * 0.07;
    out.rgba[2] = 0.029 + (x.abs() + y.abs()).min(1.0) * 0.08;
}

#[inline(always)]
fn spawn_camera(mut commands: Commands) {
    commands.spawn(Camera2d);
}

#[inline(always)]
fn frame(
    time: Res<Time>,
    keys: Res<ButtonInput<KeyCode>>,
    mut daylight: ResMut<Daylight>,
    mut clear: ResMut<ClearColor>,
) {
    keyboard_state(&keys, &mut daylight);
    let pulse = (time.elapsed_secs() * 0.35).sin() * 0.004;
    let rgba = daylight.rgba;
    clear.0 = Color::srgba(rgba[0] + pulse, rgba[1] + pulse, rgba[2] + pulse, rgba[3]);
}

#[bevy_main]
pub fn main() {
    let window = Window {
        title: String::from("Arxumbra Daylight"),
        present_mode: PresentMode::AutoVsync,
        ..Default::default()
    };
    App::new()
        .insert_resource(Daylight::new())
        .insert_resource(ClearColor(Color::BLACK))
        .add_plugins(DefaultPlugins.set(WindowPlugin {
            primary_window: Some(window),
            ..Default::default()
        }))
        .add_systems(Startup, spawn_camera)
        .add_systems(Update, frame)
        .run();
}
