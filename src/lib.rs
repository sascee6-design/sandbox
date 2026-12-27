use bevy::core_pipeline::tonemapping::{DebandDither, Tonemapping};
use bevy::prelude::*;
use bevy::render::RenderPlugin;
use bevy::render::settings::{WgpuFeatures, WgpuSettings};
use bevy::render::view::Msaa;
use bevy::window::RequestRedraw;
use bevy::winit::{UpdateMode, WinitSettings};
use core::time::Duration;

/// Menu width, percent of the window.
const WIDTH: f32 = 100.0 / 3.0;
/// Seconds for a full slide.
const SLIDE: f32 = 0.25;
/// Shortest horizontal swipe, logical pixels.
const SWIPE: f32 = 48.0;

/// Where the menu is heading and how much of it has slid in (0..=1).
#[derive(Component)]
struct Menu {
    open: bool,
    shown: f32,
}

#[bevy_main]
pub fn main() {
    let idle = UpdateMode::reactive_low_power(Duration::from_secs(1));
    // Flat colours need no optional GPU features, and requesting everything the
    // driver advertises fails device creation on ARM64 software Vulkan.
    let gpu =
        WgpuSettings { features: WgpuFeatures::empty(), disabled_features: Some(WgpuFeatures::all()), ..default() };
    let window = Window {
        title: "Arxumbra Daylight".into(),
        canvas: Some("#app".into()),
        fit_canvas_to_parent: true,
        ..default()
    };
    App::new()
        .insert_resource(ClearColor(Color::BLACK))
        .insert_resource(WinitSettings { focused_mode: idle, unfocused_mode: idle })
        .add_plugins(
            DefaultPlugins
                .set(WindowPlugin { primary_window: Some(window), ..default() })
                .set(RenderPlugin { render_creation: gpu.into(), ..default() }),
        )
        .add_systems(Startup, setup)
        .add_systems(Update, slide)
        .run();
}

fn setup(mut commands: Commands) {
    commands.spawn((Camera2d, Msaa::Off, Tonemapping::None, DebandDither::Disabled));
    commands.spawn((
        Menu { open: true, shown: 1.0 },
        Node { position_type: PositionType::Absolute, width: percent(WIDTH), height: percent(100), ..default() },
        BackgroundColor(Color::srgb_u8(32, 32, 36)),
    ));
}

/// Escape toggles the menu, a horizontal swipe opens (right) or closes (left) it.
fn slide(
    keys: Res<ButtonInput<KeyCode>>,
    touches: Res<Touches>,
    time: Res<Time>,
    menu: Single<(&mut Menu, &mut Node)>,
    mut redraw: MessageWriter<RequestRedraw>,
) {
    let (mut menu, mut node) = menu.into_inner();
    if keys.just_pressed(KeyCode::Escape) {
        menu.open = !menu.open;
    }
    for swipe in touches.iter_just_released().map(|touch| touch.distance()) {
        if swipe.x.abs() >= SWIPE && swipe.x.abs() > swipe.y.abs() {
            menu.open = swipe.x > 0.0;
        }
    }
    let goal = if menu.open { 1.0 } else { 0.0 };
    if menu.shown != goal {
        // The first frame after idling reports a long delta; cap it so the slide is seen.
        let step = time.delta_secs().min(1.0 / 30.0) / SLIDE;
        menu.shown += (goal - menu.shown).clamp(-step, step);
        let eased = menu.shown * menu.shown * (3.0 - 2.0 * menu.shown);
        node.left = percent(WIDTH * (eased - 1.0));
        redraw.write(RequestRedraw);
    }
}
