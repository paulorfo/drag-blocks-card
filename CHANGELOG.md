# Changelog

## 1.0.0 - 2026-12-17

First public release.

- Blocks of any cards in columns with no blank gaps: each block goes under the column that ends highest.
- `max_columns`, `min_width`, `column_gap`, `row_gap`.
- `wide` (entity or `true`) and `wide_state`: a block takes the full width, at the top, while the entity is in that state.
- `phone_order` and `phone_order_when` for a different order in one column.
- **Edit layout** with `layout_key`: drag blocks between columns with the mouse, or hold 0.35 s and drag on a phone. Auto, Cancel, Save and Esc. Saved per Home Assistant user and per number of columns, with a local copy to avoid a jump on load.
- `block_swipe` for hass-swipe-navigation, `edit_button_text`, CSS variable `--db-card-gap`.
- Dashboard edit mode and card editor preview: all child cards shown, Edit layout hidden.
- Visual editor for the basic options, blocks edited as YAML. `getStubConfig` and card picker entry.
