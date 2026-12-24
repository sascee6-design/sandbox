#![feature(portable_simd)]

use bevy::prelude::*;
use bevy::window::PresentMode;
use std::simd::f32x4;

const AXES: usize = 4;
const MENU_WIDTH: f32 = 33.3;
const MENU_HEIGHT: f32 = 100.0;
const GRAY: f32 = 0.4;

#[derive(Resource)]
#[repr(C, align(64))]
struct Daylight {
    rgba: [f32; 4],
    keys: [u8; AXES],
}

impl Daylight {
    #[inline(always)]
    const fn new() -> Self {
        Self {
            rgba: [GRAY, GRAY, GRAY, 1.0],
            keys: [0; AXES],
        }
    }
}

#[derive(Component)]
struct Menu;

#[cfg(all(target_os = "linux", target_env = "musl"))]
#[no_mangle]
pub extern "C" fn abort() -> ! {
    std::process::exit(134)
}

#[inline(always)]
fn keyboard_state(keys: &ButtonInput<KeyCode>, out: &mut Daylight) {
    unsafe {
        let state = out.keys.as_mut_ptr();
        *state = (keys.pressed(KeyCode::KeyA) | keys.pressed(KeyCode::ArrowLeft)) as u8;
        *state.add(1) = (keys.pressed(KeyCode::KeyD) | keys.pressed(KeyCode::ArrowRight)) as u8;
        *state.add(2) = (keys.pressed(KeyCode::KeyW) | keys.pressed(KeyCode::ArrowUp)) as u8;
        *state.add(3) = (keys.pressed(KeyCode::KeyS) | keys.pressed(KeyCode::ArrowDown)) as u8;
        let x = (*state.add(1) as f32) - (*state as f32);
        let y = (*state.add(2) as f32) - (*state.add(3) as f32);
        let d = (x.abs() + y.abs()).min(1.0) * 0.1;
        let base = f32x4::from_array([GRAY, GRAY, GRAY, 1.0]);
        let gain = f32x4::from_array([d, d, d, 0.0]);
        out.rgba = (base + gain).to_array();
    }
}

#[inline(always)]
fn spawn(mut commands: Commands) {
    commands.spawn(Camera2d);
    commands.spawn((
        Node {
            position_type: PositionType::Absolute,
            left: Val::Px(0.0),
            top: Val::Px(0.0),
            width: Val::Percent(MENU_WIDTH),
            height: Val::Percent(MENU_HEIGHT),
            ..Default::default()
        },
        BackgroundColor(Color::srgba(GRAY, GRAY, GRAY, 1.0)),
        Menu,
    ));
}

#[inline(always)]
fn frame(
    time: Res<Time>,
    keys: Res<ButtonInput<KeyCode>>,
    mut daylight: ResMut<Daylight>,
    mut panels: Query<&mut BackgroundColor, With<Menu>>,
) {
    keyboard_state(&keys, &mut daylight);
    let pulse = (time.elapsed_secs() * 0.35).sin() * 0.004;
    let v = f32x4::from_array(daylight.rgba) + f32x4::from_array([pulse, pulse, pulse, 0.0]);
    let [r, _, _, a] = v.to_array();
    let color = Color::srgba(r, r, r, a);
    for mut background in &mut panels {
        background.0 = color;
    }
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
        .add_systems(Startup, spawn)
        .add_systems(Update, frame)
        .run();
}
