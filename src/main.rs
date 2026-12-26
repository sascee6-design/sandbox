#![feature(portable_simd)]

use bevy::DefaultPlugins;
use bevy::app::{App, PluginGroup, Startup, Update};
use bevy::camera::{Camera2d, ClearColor};
use bevy::color::{Color, Srgba};
use bevy::ecs::component::Component;
use bevy::ecs::query::With;
use bevy::ecs::resource::Resource;
use bevy::ecs::system::{Commands, Query, Res, ResMut};
use bevy::input::ButtonInput;
use bevy::input::keyboard::KeyCode;
use bevy::prelude::bevy_main;
use bevy::time::Time;
use bevy::ui::{BackgroundColor, Node, PositionType, Val};
use bevy::window::{ExitCondition, PresentMode, Window, WindowPlugin};
use std::simd::f32x4;

const MENU_WIDTH: f32 = 33.3;
const MENU_HEIGHT: f32 = 100.0;
const GRAY: f32 = 0.4;
const GAIN: f32 = 0.1;
const PULSE_FREQ: f32 = 0.35;
const PULSE_AMP: f32 = 0.004;
const INV_TAU: f32 = core::f32::consts::FRAC_1_PI * 0.5;
const BASE: f32x4 = f32x4::from_array([GRAY, GRAY, GRAY, 1.0]);

#[derive(Resource)]
#[repr(C, align(64))]
struct Daylight {
    rgba: f32x4,
    last_bits: u32,
}

#[derive(Component)]
struct Menu;

#[inline(always)]
fn fast_sin(x: f32) -> f32 {
    let t = x.mul_add(INV_TAU, -x.mul_add(INV_TAU, 0.5).floor());
    let y = t * 2.0;
    let w = y * (1.0 - y.abs()) * 4.0;
    0.225_f32.mul_add(w.mul_add(w.abs(), -w), w)
}

#[inline(always)]
fn sample_brightness(keys: &ButtonInput<KeyCode>) -> f32 {
    let l = (keys.pressed(KeyCode::KeyA) | keys.pressed(KeyCode::ArrowLeft)) as u32 as f32;
    let r = (keys.pressed(KeyCode::KeyD) | keys.pressed(KeyCode::ArrowRight)) as u32 as f32;
    let u = (keys.pressed(KeyCode::KeyW) | keys.pressed(KeyCode::ArrowUp)) as u32 as f32;
    let d = (keys.pressed(KeyCode::KeyS) | keys.pressed(KeyCode::ArrowDown)) as u32 as f32;
    ((r - l).abs() + (u - d).abs()).min(1.0).mul_add(GAIN, GRAY)
}

#[inline(always)]
fn spawn(mut commands: Commands) {
    let node = Node {
        position_type: PositionType::Absolute,
        left: Val::Px(0.0),
        top: Val::Px(0.0),
        width: Val::Percent(MENU_WIDTH),
        height: Val::Percent(MENU_HEIGHT),
        ..Node::DEFAULT
    };
    let color = Color::Srgba(Srgba {
        red: GRAY,
        green: GRAY,
        blue: GRAY,
        alpha: 1.0,
    });
    commands.spawn(Camera2d);
    commands.spawn((node, BackgroundColor(color), Menu));
}

#[inline(always)]
fn frame(
    time: Res<Time>,
    keys: Res<ButtonInput<KeyCode>>,
    mut daylight: ResMut<Daylight>,
    mut panels: Query<&mut BackgroundColor, With<Menu>>,
) {
    let lum = sample_brightness(&keys);
    let pulse = fast_sin(time.elapsed_secs() * PULSE_FREQ) * PULSE_AMP;
    let v = (f32x4::from_array([lum, lum, lum, 1.0]) + f32x4::from_array([pulse, pulse, pulse, 0.0]))
        .to_array();
    let bits = v[0].to_bits();
    if bits == daylight.last_bits {
        return;
    }
    daylight.rgba = f32x4::from_array([lum, lum, lum, 1.0]);
    daylight.last_bits = bits;
    let color = Color::Srgba(Srgba {
        red: v[0],
        green: v[0],
        blue: v[0],
        alpha: 1.0,
    });
    for mut background in &mut panels {
        background.0 = color;
    }
}

#[bevy_main]
pub fn main() {
    let window = Window {
        title: String::from("Arxumbra Daylight"),
        present_mode: PresentMode::AutoVsync,
        ..Window::default()
    };
    let plugins = DefaultPlugins.set(WindowPlugin {
        primary_window: Some(window),
        exit_condition: ExitCondition::OnPrimaryClosed,
        close_when_requested: true,
        primary_cursor_options: None,
    });
    let state = Daylight {
        rgba: BASE,
        last_bits: 0,
    };
    App::new()
        .insert_resource(state)
        .insert_resource(ClearColor(Color::BLACK))
        .add_plugins(plugins)
        .add_systems(Startup, spawn)
        .add_systems(Update, frame)
        .run();
}
