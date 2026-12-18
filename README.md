# Gapless Columns Card

A Home Assistant Lovelace card that lays out **blocks of any cards in columns with no blank gaps**, and lets **each user drag the blocks into place**, Fluidd/Mainsail style: with the mouse on a computer, or by holding and dragging on a phone.

[![hacs_badge](https://img.shields.io/badge/HACS-Custom-41BDF5.svg)](https://hacs.xyz/docs/faq/custom_repositories)
![version](https://img.shields.io/github/v/release/paulorfo/gapless-columns-card)

![Desktop, three columns](images/desktop.png)

| Edit layout on a computer | Hold and drag on a phone |
| --- | --- |
| ![Edit layout](images/edit-desktop.png) | ![Phone](images/edit-phone.png) |

## Why another layout card?

| | Gapless Columns Card | Sections view | layout-card (masonry / grid) | Drag & Drop Card |
| --- | --- | --- | --- | --- |
| Blank gaps between blocks | none: each block goes under the shortest column | rows line up, so short sections leave gaps | none (masonry) | free-form, you place each card |
| Rearrange by dragging | yes, in normal view, by any user | only in dashboard edit mode, by admins | no, edit YAML | yes, in its own edit mode |
| Arrangement saved | per Home Assistant user, per number of columns | in the dashboard, for everyone | in the dashboard | in the dashboard |
| Phone | hold 0.35 s, then drag; a quick swipe still scrolls | edit mode only | no | edit mode |
| Block full width on demand | yes, while an entity is `on` | no | no | no |
| Different order on the phone | `phone_order`, `phone_order_when` | no | partly, with media queries | no |

In short: you design the blocks in YAML once, and the people using the dashboard drag them where they want them, without edit mode and without changing the dashboard for anyone else.

## Install

### HACS (custom repository)

1. Open **HACS**, then the three-dot menu, **Custom repositories**.
2. Repository: `https://github.com/paulorfo/gapless-columns-card`, type **Dashboard**, then **Add**.
3. Search for **Gapless Columns Card**, open it and **Download**.
4. Reload the browser (HACS adds the Lovelace resource for you).

### Manual

1. Download `gapless-columns-card.js` from the [latest release](https://github.com/paulorfo/gapless-columns-card/releases/latest).
2. Copy it to `/config/www/gapless-columns-card/gapless-columns-card.js`.
3. **Settings → Dashboards → three-dot menu → Resources → Add resource**:
   - URL: `/local/gapless-columns-card/gapless-columns-card.js?v=1.0.0`
   - Type: **JavaScript module**
4. Reload the browser. Change `?v=` whenever you update the file, so browsers fetch the new one.

## Quick start

Put the card in a **panel** view (one card, full width) or in a full-width section, and list your blocks:

```yaml
type: custom:gapless-columns-card
layout_key: home          # turns on Edit layout
blocks:
  - id: lights
    cards:
      - type: heading
        heading: Lights
      - type: tile
        entity: light.kitchen
      - type: tile
        entity: light.living_room
  - id: climate
    cards:
      - type: thermostat
        entity: climate.living_room
  - id: weather
    cards:
      - type: weather-forecast
        entity: weather.home
```

A **block** is a small stack of cards that always stays together, like a section. Blocks are placed one by one, each under the column that currently ends highest, so the first blocks stay at the top and there are no blank gaps.

## Options

| Option | Type | Default | Description |
| --- | --- | --- | --- |
| `blocks` | list | **required** | The blocks, in order. See [Block options](#block-options). |
| `max_columns` | number | `3` | Most columns to use. |
| `min_width` | number (px) | `320` | Narrowest a column may be. The card uses as many columns as fit, up to `max_columns`. |
| `column_gap` | number (px) | `32` | Space between columns. |
| `row_gap` | number (px) | `8` | Space between blocks in a column. |
| `layout_key` | string | none | Turns on **Edit layout**. The arrangement is saved per user under this key (letters, digits and `_`). Use a different key for each card. |
| `block_swipe` | boolean | `false` | Adds the `swiper` class, so [hass-swipe-navigation](https://github.com/zanna-37/hass-swipe-navigation) does not change views when you swipe or drag on this card. |
| `edit_button_text` | string | `Edit layout` | Text of the edit button. `''` shows only the icon. |

CSS variable: `--gc-card-gap` (default `8px`) sets the space between cards inside a block, for example with card-mod.

### Block options

| Option | Type | Description |
| --- | --- | --- |
| `cards` | list | **Required.** Any cards: core, Mushroom, Bubble Card, button-card, other custom cards. |
| `id` | string | Name used to remember where the block was dragged. Defaults to the `name` or `title` of its first card that has one. Give every block an `id` if you plan to rename cards. |
| `title` | string | Name shown on the block's tile in Edit layout. Defaults to the first card's `name`/`title`, then `id`. |
| `wide` | entity id or `true` | The block takes the full width while this entity is `on` (or always, with `true`). While wide it is placed at the top, above the columns. Ignored with one column. |
| `wide_state` | string or list | State(s) of `wide` that mean full width. Default `on`. |
| `phone_order` | number | Position in one column (phone) when no arrangement is saved. `0` is first. Blocks without it keep their order. |
| `phone_order_when` | object | `{ entity, state, order }`: in one column, while `entity` is in `state` (a string or a list), the block moves to position `order`, even over a saved arrangement. |

### Cards inside a block

Each card is rendered by Home Assistant's own card element, so it works as it does in a section:

- `visibility` conditions work; a block whose cards are all hidden takes no space.
- `grid_options: { columns: 6 }` puts two cards side by side in a block (12 columns = full width), and `grid_options: { rows: 2 }` fixes the height, as in a sections view.

## Examples

### A block that goes full width on demand

```yaml
type: custom:gapless-columns-card
layout_key: cameras
blocks:
  - id: camera
    wide: input_boolean.camera_large      # full width while this is on
    cards:
      - type: picture-entity
        entity: camera.porch
      - type: tile
        entity: input_boolean.camera_large
        name: Larger
  - id: lights
    cards:
      - type: tile
        entity: light.porch
```

### A different order on the phone

```yaml
type: custom:gapless-columns-card
blocks:
  - id: lights
    cards: [...]
  - id: media
    phone_order: 0            # first on the phone
    cards: [...]
  - id: washer
    phone_order_when:         # jumps to second while the washer runs
      entity: sensor.washer_status
      state: [washing, rinsing, spinning]
      order: 1
    cards: [...]
```

### Two independent layouts

Each card needs its own `layout_key`; otherwise both would share one saved arrangement.

```yaml
type: vertical-stack
cards:
  - type: custom:gapless-columns-card
    layout_key: upstairs
    blocks: [...]
  - type: custom:gapless-columns-card
    layout_key: downstairs
    blocks: [...]
```

## Edit layout

With `layout_key` set, an **Edit layout** button appears at the top right of the card.

- **Computer:** click Edit layout, drag the tiles between columns with the mouse, then **Save**. Each tile's height follows its block's height, so you can see how the columns will balance.
- **Phone:** tap Edit layout, **hold a tile for about a third of a second** (it lights up and the phone vibrates), then drag it. A quick swipe still scrolls the page. Near the top or bottom of the screen the page scrolls by itself while you drag.
- **Auto** forgets the saved arrangement for this number of columns and goes back to the YAML order.
- **Cancel** or **Esc** leaves without saving.

How it is saved:

- Per Home Assistant **user**, in Home Assistant's frontend user data (`frontend/set_user_data`, key `gapless_columns_<layout_key>`), so it follows the user to every device. A copy in the browser's local storage avoids a jump while the page loads.
- One arrangement **per number of columns**: the phone (1 column), a tablet (2) and a computer (3) each keep their own.
- Blocks added to the YAML later, or not in the saved arrangement, go under the shortest column. Blocks removed from the YAML are ignored.
- A block whose cards are hidden right now still has a tile ("hidden now"), so you can place it.
- A full-width (`wide`) block is always placed at the top while it is wide.

On a computer the button only shows when there is a mouse or trackpad; with one column (phone) it always shows.

## Dashboard edit mode

While the dashboard is in edit mode, or in the card editor preview, the card shows every child card (ignoring `visibility`, as Home Assistant does in edit mode) and hides Edit layout, so it does not get in the way of Home Assistant's own editing.

The visual editor covers the basic options. **Blocks are edited as YAML** in the same editor: Home Assistant's visual editor cannot open cards nested inside a custom card.

## Limitations

- The child cards cannot be edited with the visual editor; use the YAML box (or the code editor).
- `layout_key` arrangements are per user. There is no "save for everyone" button: what the YAML says is the shared default.
- Changing a block's `id` (or the name of its first card, when there is no `id`) makes the card forget where that block was dragged.
- Dragging needs the Home Assistant connection to save; if saving fails, the bar says so and keeps the edit open.
- In a sections view, put the card in a section set to full width; in a masonry view it takes one masonry column. A **panel** view gives it the whole screen and works best.
- Tested on Home Assistant 2026.12 in Chromium, on a desktop and at a phone-sized viewport with touch input. Safari/iOS should work (it uses standard pointer and touch events) but has not been tested yet; reports are welcome.

## Credits

Started as the layout of a 3D-printer dashboard and grew into its own card. MIT licensed, see [LICENSE](LICENSE).
