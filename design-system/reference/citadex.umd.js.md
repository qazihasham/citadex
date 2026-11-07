# citadex.umd.js

The same components as citadex.js, as a UMD build on `window.Citadex` (used by gallery.html). Behaviour is identical to citadex.js; prefer reading citadex.js.

Reference only: this is the original Citadex Navy implementation, kept for its styling, motion and UI behaviour. App code is written fresh in the chosen framework from these references; do not import this file.

```js
/* @ds-bundle: {"format":4,"namespace":"Citadex","components":[{"name":"Icon"},{"name":"AppIcon"},{"name":"Avatar"},{"name":"Badge"},{"name":"Tag"},{"name":"Kbd"},{"name":"Button"},{"name":"IconButton"},{"name":"Chip"},{"name":"SegmentedControl"},{"name":"Tabs"},{"name":"Menu"},{"name":"TextField"},{"name":"Select"},{"name":"SearchField"},{"name":"Checkbox"},{"name":"RadioGroup"},{"name":"Switch"},{"name":"OptionCards"},{"name":"Slider"},{"name":"ImagePicker"},{"name":"Composer"},{"name":"ResearchBox"},{"name":"Dropzone"},{"name":"Alert"},{"name":"Toast"},{"name":"Tooltip"},{"name":"Spinner"},{"name":"Progress"},{"name":"GenerationEstimate"},{"name":"Skeleton"},{"name":"EmptyState"},{"name":"Sheet"},{"name":"Dialog"},{"name":"AppBar"},{"name":"Panel"},{"name":"PanelSection"},{"name":"NotebookCard"},{"name":"ProjectCard"},{"name":"ListRow"},{"name":"SourceRow"},{"name":"StudioTile"},{"name":"OutputRow"},{"name":"SuggestionCard"}]} */
(function () {
  var R = window.React, h = R.createElement, useState = R.useState, useEffect = R.useEffect, useRef = R.useRef, useId = R.useId;

  function cx() { var o = []; for (var i = 0; i < arguments.length; i++) { if (arguments[i]) o.push(arguments[i]); } return o.join(' '); }
  function rest(p, keys) { var o = {}; for (var k in p) { if (keys.indexOf(k) < 0) o[k] = p[k]; } return o; }
  function tok(c) { if (!c) return undefined; return (c.charAt(0) === '#' || c.indexOf('(') >= 0) ? c : 'var(--' + c + ')'; }
  function useCtl(value, initial, onChange) {
    var s = useState(initial);
    var cur = value !== undefined ? value : s[0];
    return [cur, function (n) { if (value === undefined) s[1](n); if (onChange) onChange(n); }];
  }

  /* Icons: 24px grid, 1.7 stroke, round caps. "R x y w h rx" = rect, "C cx cy r" = circle, anything else = path. */
  var ICONS = {
    'plus': ['M12 5v14M5 12h14'],
    'close': ['M6 6l12 12M18 6L6 18'],
    'check': ['M5 12.5l4.5 4.5L19 7.5'],
    'chevron-down': ['M7 10l5 5 5-5'],
    'chevron-right': ['M10 7l5 5-5 5'],
    'arrow-up': ['M12 19V5M6 11l6-6 6 6'],
    'arrow-right': ['M5 12h14M13 6l6 6-6 6'],
    'return': ['M6 5v7a3 3 0 0 0 3 3h10M15 11l4 4-4 4'],
    'more': ['M12 5.5v.01M12 12v.01M12 18.5v.01'],
    'search': ['C11 11 6.5', 'M20 20l-4.2-4.2'],
    'globe': ['C12 12 8.5', 'M3.5 12h17', 'M12 3.5c2.4 2.6 3.6 5.4 3.6 8.5s-1.2 5.9-3.6 8.5c-2.4-2.6-3.6-5.4-3.6-8.5s1.2-5.9 3.6-8.5z'],
    'spark': ['M10.5 4l1.6 4.4 4.4 1.6-4.4 1.6-1.6 4.4-1.6-4.4L4.5 10l4.4-1.6z', 'M18 14.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z'],
    'upload': ['M12 15V4M7.5 8.5L12 4l4.5 4.5M5 15v3.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V15'],
    'audio': ['M4 10v4M7.5 7v10M11 9.5v5M14.5 11v2', 'M18.5 3.5l.7 1.8 1.8.7-1.8.7-.7 1.8-.7-1.8-1.8-.7 1.8-.7z'],
    'slides': ['R3.5 5.5 17 13 2', 'M7.5 5.5v13M16.5 5.5v13'],
    'video': ['R3.5 6 12.5 12 3', 'M16 10.5l4.5-2.5v8L16 13.5'],
    'mind': ['R3.5 9.5 5 5 1.2', 'R15.5 4 5 5 1.2', 'R15.5 15 5 5 1.2', 'M8.5 12H12M12 6.5v11M12 6.5h3.5M12 17.5h3.5'],
    'report': ['R4.5 6.5 12 14 2', 'M8 3.5h9.5a2 2 0 0 1 2 2V15M8 11h5M8 14.5h3'],
    'cards': ['R7.5 3.5 11 15 2.2', 'M7.5 6.5H6.5A1.5 1.5 0 0 0 5 8v11a1.5 1.5 0 0 0 1.5 1.5h8a1.5 1.5 0 0 0 1.5-1.5v-.5'],
    'quiz': ['R4 4 16 16 3.5', 'M9.8 9.6a2.3 2.3 0 0 1 4.4.9c0 1.5-2.2 2-2.2 3.2', 'M12 16.4v.01'],
    'infographic': ['M5 20V11M10 20V5M15 20v-7M20 20V8'],
    'table': ['M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.5M4.5 12h.5M4.5 17.5h.5'],
    'markdown': ['R3 5.5 18 13 2.5', 'M6.5 15V9l2.5 3 2.5-3v6M15.5 9v6M13.6 13l1.9 2 1.9-2'],
    'file': ['M6.5 3.5h7l4 4v13h-11z', 'M13.5 3.5v4h4M9 13h6M9 16.5h4'],
    'pin': ['M9 4h6M10 4v5l-3 4h10l-3-4V4M12 13v7'],
    'copy': ['R8.5 8.5 11 11 2.5', 'M15.5 8.5v-2a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2'],
    'settings': ['C12 12 3', 'M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M6 6l1.6 1.6M16.4 16.4L18 18M6 18l1.6-1.6M16.4 7.6L18 6'],
    'user': ['C12 9 3.5', 'M5.5 19.5c1.2-3.2 3.6-4.8 6.5-4.8s5.3 1.6 6.5 4.8'],
    'sort': ['M4 7h16M4 12h10M4 17h5'],
    'grid': ['R4 4 6.5 6.5 1.6', 'R13.5 4 6.5 6.5 1.6', 'R4 13.5 6.5 6.5 1.6', 'R13.5 13.5 6.5 6.5 1.6'],
    'list': ['M9 6.5h11M9 12h11M9 17.5h11M4.5 6.5h.5M4.5 12h.5M4.5 17.5h.5'],
    'play': ['M8 5.5v13l10.5-6.5z'],
    'folder': ['M3.5 7.5a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z'],
    'cycle': ['M19 12a7 7 0 0 1-12.1 4.8M5 12a7 7 0 0 1 12.1-4.8', 'M17.5 3.5v3.8h-3.8M6.5 20.5v-3.8h3.8'],
    'panel-left': ['R3.5 4.5 17 15 3', 'M9.5 4.5v15'],
    'panel-right': ['R3.5 4.5 17 15 3', 'M14.5 4.5v15'],
    'tune': ['M4 7h9M17 7h3M4 17h3M11 17h9', 'C15 7 2', 'C9 17 2'],
    'link': ['M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1', 'M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1'],
    'share': ['M12 4v11M8 8l4-4 4 4', 'M5 13v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5'],
    'pencil': ['M4 20l1-4.5L15.5 5a2.1 2.1 0 0 1 3 3L8 18.5zM13.5 7l3 3'],
    'trash': ['M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13'],
    'info-circle': ['C12 12 8.5', 'M12 11v5M12 8v.01'],
    'check-circle': ['C12 12 8.5', 'M8.5 12.5l2.5 2.5 4.5-5'],
    'alert-triangle': ['M12 4l9 15.5H3z', 'M12 10v4M12 17v.01'],
    'x-circle': ['C12 12 8.5', 'M9 9l6 6M15 9l-6 6'],
    'goggles': ['M3.5 9.5a2 2 0 0 1 2-2h13a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-3.2l-2-2.2a1.7 1.7 0 0 0-2.6 0l-2 2.2H5.5a2 2 0 0 1-2-2z'],
    'chart': ['R3.5 3.5 17 17 3.5', 'M8 16.5v-4M12 16.5v-8M16 16.5v-6'],
    'brain': ['M12 6a2.6 2.6 0 0 0-5.1-.3A3 3 0 0 0 4.6 10a3 3 0 0 0 .5 5.3A2.8 2.8 0 0 0 9 19.2a2.6 2.6 0 0 0 3-1.2z', 'M12 6a2.6 2.6 0 0 1 5.1-.3 3 3 0 0 1 2.3 4.3 3 3 0 0 1-.5 5.3 2.8 2.8 0 0 1-3.9 3.9 2.6 2.6 0 0 1-3-1.2'],
    'home': ['M4 11l8-6.5 8 6.5V19a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19z', 'M10 20.5v-5h4v5'],
    'scales': ['M12 4v16M7.5 20h9M5 7.5h14M5 7.5l-2.6 6a2.6 2.6 0 0 0 5.2 0zM19 7.5l-2.6 6a2.6 2.6 0 0 0 5.2 0z'],
    'compass': ['C12 12 8.5', 'M15.5 8.5l-2 5-5 2 2-5z'],
    'clock': ['C12 12 8.5', 'M12 7.5V12l3 2'],
    'layers': ['M12 4l8 4-8 4-8-4z', 'M4 12l8 4 8-4', 'M4 16l8 4 8-4'],
    'book': ['M5.5 18.5V5.5a2 2 0 0 1 2-2H19v13H7.5a2 2 0 0 0-2 2 2 2 0 0 0 2 2H19', 'M9 7.5h6']
  };
  var ICON_NAMES = Object.keys(ICONS);

  function Icon(p) {
    var name = p.name, size = p.size || 20, d = ICONS[name] || [];
    var kids = d.map(function (s, i) {
      var t = s.charAt(0);
      if (t === 'R' || t === 'C') {
        var a = s.slice(1).trim().split(/\s+/).map(Number);
        return t === 'R' ? h('rect', { key: i, x: a[0], y: a[1], width: a[2], height: a[3], rx: a[4] || 0 }) : h('circle', { key: i, cx: a[0], cy: a[1], r: a[2] });
      }
      return h('path', { key: i, d: s });
    });
    var sw = p.strokeWidth || (name === 'more' ? 3.2 : size <= 16 ? 1.9 : 1.7);
    return h('svg', {
      className: cx('cx-ic', p.className), width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
      strokeWidth: sw, strokeLinecap: 'round', strokeLinejoin: 'round',
      role: p.label ? 'img' : undefined, 'aria-label': p.label, 'aria-hidden': p.label ? undefined : true, focusable: 'false'
    }, kids);
  }
  Icon.names = ICON_NAMES;

  function Logo() {
    return h('span', { className: 'cx-mark', 'aria-hidden': true },
      h('svg', { width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.7, strokeLinecap: 'round' },
        h('path', { d: 'M4 8.5c2.7-2 5.3-2 8 0s5.3 2 8 0' }), h('path', { d: 'M4 13c2.7-2 5.3-2 8 0s5.3 2 8 0' }), h('path', { d: 'M4 17.5c2.7-2 5.3-2 8 0s5.3 2 8 0', opacity: 0.5 })));
  }

  function AppIcon(p) {
    var size = p.size || 'md';
    return h('span', {
      className: cx('cx-appicon', 'cx-appicon--' + size, p.className), style: { background: tok(p.color || 'cobalt') },
      role: p.label ? 'img' : undefined, 'aria-label': p.label, 'aria-hidden': p.label ? undefined : true
    }, p.children || h(Icon, { name: p.icon || 'cycle', size: size === 'sm' ? 16 : size === 'lg' ? 26 : 24 }));
  }

  function Avatar(p) {
    return h('span', { className: cx('cx-avatar', 'cx-avatar--' + (p.size || 'md')), role: 'img', 'aria-label': p.name || 'Account' },
      p.initials || h(Icon, { name: 'user', size: p.size === 'sm' ? 16 : 20 }));
  }

  function Badge(p) { return h('span', { className: cx('cx-badge', 'cx-badge--' + (p.tone || 'neutral'), p.className) }, p.children); }

  // Tags are the person's own words, so they never carry colour. onRemove adds a remove button for custom tags.
  function Tag(p) {
    return h('span', { className: cx('cx-tag', p.onRemove && 'has-x') }, p.children,
      p.onRemove && h('button', { type: 'button', className: 'cx-tag__x', 'aria-label': 'Remove tag ' + p.children, onClick: p.onRemove }, h(Icon, { name: 'close', size: 14 })));
  }

  function Kbd(p) { return h('kbd', { className: cx('cx-kbd', p.className) }, p.children); }

  function Spinner(p) {
    var s = p.size || 20;
    return h('svg', { className: cx('cx-spin', p.className), width: s, height: s, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2.2, strokeLinecap: 'round', role: 'img', 'aria-label': p.label || 'Loading' },
      h('circle', { cx: 12, cy: 12, r: 8, opacity: 0.28 }), h('path', { d: 'M20 12a8 8 0 0 0-8-8' }));
  }

  function Button(p) {
    var v = p.variant || 'tonal', s = p.size || 'md';
    var o = rest(p, ['variant', 'size', 'icon', 'iconRight', 'loading', 'className', 'children', 'href']);
    var tag = p.href ? 'a' : 'button';
    return h(tag, Object.assign(p.href ? { href: p.href } : { type: 'button' }, o, {
      className: cx('cx-btn', 'cx-btn--' + v, 'cx-btn--' + s, p.loading && 'is-loading', p.className),
      disabled: p.href ? undefined : (p.disabled || p.loading), 'aria-busy': p.loading || undefined
    }),
      p.loading ? h(Spinner, { size: 16, label: 'Working' }) : (p.icon && h(Icon, { name: p.icon, size: 18 })),
      h('span', { className: 'cx-btn__label' }, p.children),
      p.iconRight && h(Icon, { name: p.iconRight, size: 18 }));
  }

  function IconButton(p) {
    var o = rest(p, ['icon', 'label', 'variant', 'pressed', 'className']);
    return h('button', Object.assign({ type: 'button' }, o, {
      className: cx('cx-iconbtn', p.variant === 'round' && 'cx-iconbtn--round', p.className),
      'aria-label': p.label, title: p.label, 'aria-pressed': p.pressed == null ? undefined : !!p.pressed
    }), h(Icon, { name: p.icon }));
  }

  function Chip(p) {
    var o = rest(p, ['icon', 'selected', 'shape', 'className', 'children', 'count']);
    return h('button', Object.assign({ type: 'button' }, o, {
      className: cx('cx-chip', p.shape && 'cx-chip--' + p.shape, p.className), 'aria-pressed': p.selected == null ? undefined : !!p.selected
    }),
      p.icon && h(Icon, { name: p.icon, size: 16 }), p.children,
      p.count != null && h('span', { className: 'cx-chip__n' }, p.count));
  }

  function SegmentedControl(p) {
    var opts = p.options || [];
    var c = useCtl(p.value, p.defaultValue !== undefined ? p.defaultValue : (opts[0] || {}).value, p.onChange);
    return h('div', { className: 'cx-seg', role: 'group', 'aria-label': p.label },
      opts.map(function (o) {
        var on = c[0] === o.value;
        return h('button', { type: 'button', key: o.value, 'aria-pressed': on, onClick: function () { c[1](o.value); } },
          h(Icon, { name: 'check', size: 16, className: 'cx-seg__ck' }), o.label, o.badge && h(Badge, { tone: 'beta' }, o.badge));
      }));
  }

  function Tabs(p) {
    var items = p.items || [];
    var c = useCtl(p.value, p.defaultValue !== undefined ? p.defaultValue : (items[0] || {}).value, p.onChange);
    return h('nav', { className: 'cx-tabs', 'aria-label': p.label || 'Sections' },
      items.map(function (t) {
        return h('button', { type: 'button', key: t.value, className: 'cx-tab', 'aria-pressed': c[0] === t.value, onClick: function () { c[1](t.value); } },
          t.icon && h(Icon, { name: t.icon, size: 16 }), t.label);
      }));
  }

  function Menu(p) {
    var c = useCtl(p.open, !!p.defaultOpen, p.onOpenChange);
    var align = p.align || 'start';
    var trigger = p.triggerIcon
      ? h(IconButton, { icon: p.triggerIcon, label: p.triggerLabel || p.label, 'aria-haspopup': 'menu', 'aria-expanded': !!c[0], onClick: function () { c[1](!c[0]); } })
      : h(Button, { variant: 'tonal', iconRight: 'chevron-down', 'aria-haspopup': 'menu', 'aria-expanded': !!c[0], onClick: function () { c[1](!c[0]); } }, p.triggerLabel || p.label);
    var items = p.items || [];
    return h('div', { className: 'cx-menu-anchor' }, trigger,
      c[0] && h(R.Fragment, null,
        h('button', { className: 'cx-menu-scrim', 'aria-label': 'Close menu', tabIndex: -1, onClick: function () { c[1](false); } }),
        h('div', { className: cx('cx-menu', 'cx-menu--' + align), role: 'menu', 'aria-label': p.label, onKeyDown: function (e) { if (e.key === 'Escape') c[1](false); } },
          items.map(function (it, i) {
            if (it.type === 'header') return h('div', { key: i, className: 'cx-menu__h', role: 'presentation' }, it.label);
            if (it.type === 'separator') return h('div', { key: i, className: 'cx-menu__sep', role: 'separator' });
            var checkable = it.checked != null;
            return h('button', {
              key: i, type: 'button', role: checkable ? 'menuitemcheckbox' : 'menuitem', 'aria-checked': checkable ? !!it.checked : undefined,
              className: cx('cx-menu__item', it.danger && 'is-danger'),
              onClick: function () { if (it.onSelect) it.onSelect(); if (!checkable) c[1](false); }
            },
              checkable && h('span', { className: 'cx-check__box' }, h(Icon, { name: 'check', size: 14 })),
              it.icon && h(Icon, { name: it.icon, size: 18 }),
              h('span', { className: 'cx-menu__label' }, it.label),
              it.shortcut && h(Kbd, null, it.shortcut));
          }))));
  }

  function Field(p) {
    return h('div', { className: cx('cx-field', p.error && 'is-error') },
      p.label && h('label', { className: 'cx-label', htmlFor: p.id }, p.label, p.badge && h(Badge, { tone: 'new' }, p.badge)),
      p.children,
      p.error ? h('p', { className: 'cx-error', id: p.id + '-msg' }, h(Icon, { name: 'x-circle', size: 16 }), p.error)
        : p.hint ? h('p', { className: 'cx-hint', id: p.id + '-msg' }, p.hint) : null);
  }

  function TextField(p) {
    var gid = useId(), id = p.id || gid;
    var o = rest(p, ['label', 'hint', 'error', 'className', 'id', 'multiline', 'kbd', 'onAcceptSuggestion', 'badge']);
    var ctl = h(p.multiline ? 'textarea' : 'input', Object.assign({}, o, {
      id: id, className: cx('cx-input', p.multiline && 'cx-input--multi', p.className),
      'aria-invalid': p.error ? true : undefined, 'aria-describedby': (p.error || p.hint) ? id + '-msg' : undefined,
      onKeyDown: function (e) {
        if (p.kbd && p.onAcceptSuggestion && e.key === 'Tab' && !e.shiftKey && !e.target.value) { e.preventDefault(); p.onAcceptSuggestion(p.placeholder); }
        if (p.onKeyDown) p.onKeyDown(e);
      }
    }));
    return h(Field, { id: id, label: p.label, hint: p.hint, error: p.error, badge: p.badge },
      p.kbd ? h('div', { className: 'cx-input-wrap' }, ctl, h(Kbd, { className: 'cx-input-kbd' }, p.kbd)) : ctl);
  }

  function Select(p) {
    var gid = useId(), id = p.id || gid;
    var o = rest(p, ['label', 'hint', 'error', 'options', 'id']);
    return h(Field, { id: id, label: p.label, hint: p.hint, error: p.error },
      h('div', { className: 'cx-select' },
        h('select', Object.assign({}, o, { id: id }), (p.options || []).map(function (x) { return h('option', { key: x.value, value: x.value }, x.label); })),
        h(Icon, { name: 'chevron-down', size: 16 })));
  }

  function SearchField(p) {
    var o = rest(p, ['label', 'className']);
    return h('label', { className: cx('cx-search', p.className) },
      h(Icon, { name: 'search', size: 16 }), h('span', { className: 'cx-sr' }, p.label || 'Search'),
      h('input', Object.assign({ type: 'search', placeholder: p.label || 'Search' }, o)));
  }

  function Checkbox(p) {
    var c = useCtl(p.checked, !!p.defaultChecked, p.onChange);
    return h('button', { type: 'button', role: 'checkbox', 'aria-checked': !!c[0], className: cx('cx-check', p.className), disabled: p.disabled, onClick: function () { c[1](!c[0]); } },
      h('span', { className: 'cx-check__box' }, h(Icon, { name: 'check', size: 14 })),
      p.icon && h(Icon, { name: p.icon, className: 'cx-check__ic' }),
      p.children && h('span', { className: 'cx-check__label' }, p.children));
  }

  function RadioGroup(p) {
    var opts = p.options || [];
    var c = useCtl(p.value, p.defaultValue, p.onChange);
    return h('div', { className: 'cx-radios', role: 'radiogroup', 'aria-label': p.label },
      opts.map(function (o) {
        return h('button', { type: 'button', role: 'radio', 'aria-checked': c[0] === o.value, key: o.value, className: 'cx-radio', disabled: o.disabled, onClick: function () { c[1](o.value); } },
          h('span', { className: 'cx-radio__dot' }), o.label);
      }));
  }

  function Switch(p) {
    var c = useCtl(p.checked, !!p.defaultChecked, p.onChange);
    var gid = useId();
    var btn = h('button', {
      type: 'button', role: 'switch', 'aria-checked': !!c[0], className: 'cx-switch', disabled: p.disabled,
      'aria-labelledby': p.label ? gid : undefined, 'aria-describedby': p.description ? gid + '-d' : undefined, 'aria-label': p.label ? undefined : p.ariaLabel,
      onClick: function () { c[1](!c[0]); }
    });
    if (!p.label) return btn;
    return h('div', { className: 'cx-switch-row' },
      h('div', null, h('p', { className: 'cx-label', id: gid, style: { marginBottom: 4 } }, p.label), p.description && h('p', { className: 'cx-hint', id: gid + '-d', style: { maxWidth: 620 } }, p.description)), btn);
  }

  function OptionCards(p) {
    var opts = p.options || [];
    var c = useCtl(p.value, p.defaultValue !== undefined ? p.defaultValue : (opts[0] || {}).value, p.onChange);
    var compact = p.variant === 'compact';
    return h('div', { className: cx('cx-opts', compact && 'cx-opts--compact'), role: 'radiogroup', 'aria-label': p.label, style: p.minWidth ? { gridTemplateColumns: 'repeat(auto-fit,minmax(' + p.minWidth + 'px,1fr))' } : undefined },
      opts.map(function (o) {
        var on = c[0] === o.value;
        return h('button', { type: 'button', role: 'radio', 'aria-checked': on, key: o.value, className: 'cx-opt', onClick: function () { c[1](o.value); } },
          compact && h(Icon, { name: o.icon || 'spark', className: 'cx-opt__ic' }),
          h('span', { className: 'cx-opt__t' }, o.title, o.badge && h(Badge, { tone: 'new' }, o.badge)),
          !compact && o.description && h('span', { className: 'cx-opt__d' }, o.description),
          h('span', { className: 'cx-opt__radio' }, h(Icon, { name: 'check', size: compact ? 18 : 14 })));
      }));
  }

  function Slider(p) {
    var gid = useId();
    var min = p.min == null ? 0 : p.min, max = p.max == null ? 100 : p.max;
    var c = useCtl(p.value, p.defaultValue != null ? p.defaultValue : Math.round((min + max) / 2), p.onChange);
    var o = rest(p, ['label', 'format', 'value', 'defaultValue', 'onChange', 'min', 'max', 'hint']);
    var pct = ((c[0] - min) / (max - min)) * 100;
    return h(Field, { id: gid, label: p.label, hint: p.hint },
      h('div', { className: 'cx-slider' },
        h('input', Object.assign({}, o, { id: gid, type: 'range', min: min, max: max, value: c[0], style: { '--cx-pct': pct + '%' }, onChange: function (e) { c[1](Number(e.target.value)); } })),
        h('output', { className: 'cx-slider__v', htmlFor: gid }, p.format ? p.format(c[0]) : c[0])));
  }

  function ImagePicker(p) {
    var opts = p.options || [];
    var c = useCtl(p.value, p.defaultValue !== undefined ? p.defaultValue : (opts[0] || {}).value, p.onChange);
    var ref = useRef(null);
    function next() {
      var el = ref.current; if (!el) return;
      var end = el.scrollLeft + el.clientWidth >= el.scrollWidth - 4;
      el.scrollTo({ left: end ? 0 : el.scrollLeft + el.clientWidth * 0.8, behavior: 'smooth' });
    }
    return h('div', { className: 'cx-imgs-wrap' },
      h('div', { className: 'cx-imgs', role: 'radiogroup', 'aria-label': p.label, ref: ref },
        opts.map(function (o) {
          var on = c[0] === o.value;
          return h('button', { type: 'button', role: 'radio', 'aria-checked': on, key: o.value, className: 'cx-img', onClick: function () { c[1](o.value); } },
            h('span', { className: 'cx-img__art', style: { background: tok(o.color) || 'var(--surface-2)' } },
              o.src ? h('img', { src: o.src, alt: '', style: { width: '100%', height: '100%', objectFit: 'cover', display: 'block' } }) : o.art,
              on && h('span', { className: 'cx-img__ck' }, h(Icon, { name: 'check', size: 14 }))),
            o.label);
        })),
      opts.length > 4 && h(IconButton, { icon: 'chevron-right', label: 'Show more ' + (p.label || 'options').toLowerCase(), variant: 'round', className: 'cx-imgs-next', onClick: next }));
  }

  function Composer(p) {
    var s = useState('');
    var v = p.value !== undefined ? p.value : s[0];
    function set(x) { if (p.value === undefined) s[1](x); if (p.onChange) p.onChange(x); }
    function send() { if (!v.trim()) return; if (p.onSend) p.onSend(v.trim()); set(''); }
    var ph = p.placeholder || 'Ask a question or create something';
    return h('div', { className: 'cx-composer-wrap' }, h('div', { className: 'cx-composer' },
      p.onSettings !== false && h(IconButton, { icon: 'tune', label: 'Chat settings', onClick: typeof p.onSettings === 'function' ? p.onSettings : undefined }),
      h('input', { 'aria-label': ph, placeholder: ph, value: v, onChange: function (e) { set(e.target.value); }, onKeyDown: function (e) { if (e.key === 'Enter') { e.preventDefault(); send(); } } }),
      p.meta && h('span', { className: 'cx-composer__meta' }, p.meta),
      h('button', { type: 'button', className: 'cx-send', 'aria-label': 'Send', disabled: !v.trim(), onClick: send }, h(Icon, { name: 'arrow-up' }))));
  }

  function ResearchBox(p) {
    var q = useState(''), sc = useState(0), md = useState(0);
    var scopes = p.scopes || ['Web', 'Drive'], modes = p.modes || ['Fast Research', 'Deep Research'];
    var ph = p.placeholder || 'Search the web for new sources';
    function go() { var v = q[0].trim(); if (!v) return; if (p.onSearch) p.onSearch({ query: v, scope: scopes[sc[0]], mode: modes[md[0]] }); q[1](''); }
    return h('div', { className: 'cx-research' },
      h('input', { 'aria-label': ph, placeholder: ph, value: q[0], onChange: function (e) { q[1](e.target.value); }, onKeyDown: function (e) { if (e.key === 'Enter') go(); } }),
      h('div', { className: 'cx-research__row' },
        h(Chip, { shape: 'pill', icon: 'globe', 'aria-label': 'Search in ' + scopes[sc[0]] + '. Activate to switch.', onClick: function () { sc[1]((sc[0] + 1) % scopes.length); } }, h('span', { className: 'cx-chip__l' }, scopes[sc[0]]), h(Icon, { name: 'chevron-down', size: 14 })),
        h(Chip, { shape: 'pill', icon: 'spark', 'aria-label': 'Mode ' + modes[md[0]] + '. Activate to switch.', onClick: function () { md[1]((md[0] + 1) % modes.length); } }, h('span', { className: 'cx-chip__l' }, modes[md[0]]), h(Icon, { name: 'chevron-down', size: 14 })),
        h(IconButton, { icon: 'arrow-right', label: 'Search', className: 'cx-research__go', disabled: !q[0].trim(), onClick: go })));
  }

  function Dropzone(p) {
    var s = useState(false);
    function emit(list) { if (p.onFiles) p.onFiles(Array.prototype.slice.call(list || [])); }
    return h('label', {
      className: cx('cx-drop', s[0] && 'is-over'),
      onDragOver: function (e) { e.preventDefault(); if (!s[0]) s[1](true); },
      onDragLeave: function () { s[1](false); },
      onDrop: function (e) { e.preventDefault(); s[1](false); emit(e.dataTransfer && e.dataTransfer.files); }
    },
      h('input', { type: 'file', multiple: p.multiple !== false, accept: p.accept, onChange: function (e) { emit(e.target.files); e.target.value = ''; } }),
      h('span', { className: 'cx-drop__ic' }, h(Icon, { name: 'upload' })),
      h('span', null, s[0] ? 'Drop to add these files' : (p.title || 'Drag & drop your files, or click to browse')),
      p.hint && h('span', { className: 'cx-hint' }, p.hint));
  }

  function Alert(p) {
    var tone = p.tone || 'info';
    var ic = { info: 'info-circle', success: 'check-circle', warning: 'alert-triangle', danger: 'x-circle' }[tone];
    return h('div', { className: 'cx-alert cx-alert--' + tone, role: tone === 'danger' || tone === 'warning' ? 'alert' : 'status' },
      h(Icon, { name: ic }),
      h('div', { className: 'cx-alert__body' }, p.title && h('p', { className: 'cx-alert__t' }, p.title), p.children && h('div', { className: 'cx-alert__d' }, p.children), p.action),
      p.onDismiss && h(IconButton, { icon: 'close', label: 'Dismiss', onClick: p.onDismiss }));
  }

  function Toast(p) {
    return h('div', { className: cx('cx-toast', 'cx-toast--' + (p.tone || 'neutral')), role: 'status' },
      h(Icon, { name: p.icon || (p.tone === 'danger' ? 'x-circle' : 'check'), size: 16 }), h('span', null, p.children),
      p.action && h('button', { type: 'button', className: 'cx-toast__act', onClick: p.onAction }, p.action));
  }

  function Tooltip(p) {
    var s = useState(!!p.defaultOpen), t = useRef(null), gid = useId();
    useEffect(function () { return function () { clearTimeout(t.current); }; }, []);
    function show() { clearTimeout(t.current); t.current = setTimeout(function () { s[1](true); }, p.delay == null ? 400 : p.delay); }
    function hide() { clearTimeout(t.current); s[1](false); }
    return h('span', { className: 'cx-tip-anchor', onMouseEnter: show, onMouseLeave: hide, onFocus: function () { s[1](true); }, onBlur: hide, 'aria-describedby': s[0] ? gid : undefined },
      p.children, s[0] && h('span', { role: 'tooltip', id: gid, className: 'cx-tip' }, p.label));
  }

  function Progress(p) {
    var max = p.max || 100, v = Math.max(0, Math.min(max, p.value || 0));
    return h('div', { className: 'cx-progress' },
      h('div', { className: 'cx-progress__bar', role: 'progressbar', 'aria-label': p.label || 'Progress', 'aria-valuemin': 0, 'aria-valuemax': max, 'aria-valuenow': v },
        h('i', { style: { transform: 'scaleX(' + Math.max(0.012, v / max) + ')' } })),
      p.showValue !== false && h('span', null, v + ' / ' + max));
  }

  /* Estimate shown before a generation starts: how long it will take and how many tokens it will use. */
  function fmtTokens(n) {
    if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'M';
    if (n >= 1000) return (n / 1000).toFixed(n >= 1e5 ? 0 : 1).replace(/\.0$/, '') + 'k';
    return String(Math.round(n));
  }
  function fmtTime(s, sMax) {
    function one(x) { if (x < 60) return Math.max(5, Math.round(x / 5) * 5) + ' sec'; var m = Math.round(x / 60); if (m < 60) return m + ' min'; var hr = Math.floor(m / 60), r = m % 60; return hr + ' hr' + (r ? ' ' + r + ' min' : ''); }
    if (sMax == null || Math.round(sMax / 60) === Math.round(s / 60) && s >= 60) return one(s);
    if (s >= 60 && sMax < 3600) return Math.round(s / 60) + '\u2013' + Math.round(sMax / 60) + ' min';
    return one(s) + ' \u2013 ' + one(sMax);
  }
  function GenerationEstimate(p) {
    var busy = !!p.calculating;
    var time = p.seconds == null ? null : 'About ' + fmtTime(p.seconds, p.secondsMax);
    var tok = p.tokens == null ? null : '~' + fmtTokens(p.tokens) + (p.tokensMax ? '\u2013' + fmtTokens(p.tokensMax) : '') + ' tokens';
    return h('div', { className: cx('cx-est', busy && 'is-busy'), role: 'status', 'aria-live': 'polite' },
      p.label !== false && h('span', { className: 'cx-est__l' }, p.label || 'Estimate'),
      busy ? h('span', { className: 'cx-est__i' }, h(Spinner, { size: 16, label: 'Estimating' }), 'Estimating\u2026') : [
        time && h('span', { key: 't', className: 'cx-est__i' }, h(Icon, { name: 'clock', size: 16 }), time),
        tok && h('span', { key: 'k', className: 'cx-est__i' }, h(Icon, { name: 'layers', size: 16 }), tok)
      ],
      p.hint && h('span', { className: 'cx-est__hint' }, p.hint));
  }

  function Skeleton(p) {
    return h('span', { className: 'cx-skel', 'aria-hidden': true, style: { width: p.width || '100%', height: p.height || 14, borderRadius: p.round ? 999 : p.radius } });
  }

  function EmptyState(p) {
    return h('div', { className: 'cx-empty' }, h(Icon, { name: p.icon || 'search', size: 24 }), h('h3', null, p.title), p.children && h('p', null, p.children), p.action);
  }

  function Sheet(p) {
    var gid = useId();
    return h('section', {
      className: 'cx-sheet', role: p.modal ? 'dialog' : 'region', 'aria-modal': p.modal || undefined, 'aria-labelledby': gid,
      style: p.width ? { maxWidth: p.width, marginInline: 'auto' } : undefined
    },
      h('header', { className: 'cx-sheet__head' },
        h('h2', { className: 'cx-sheet__title', id: gid }, p.icon && h(AppIcon, { icon: p.icon, color: p.color, size: 'sm' }), p.title),
        p.onClose && h(IconButton, { icon: 'close', label: 'Close', variant: 'round', onClick: p.onClose })),
      h('div', { className: 'cx-sheet__body' }, p.children),
      p.footer && h('footer', { className: 'cx-sheet__foot' }, p.footer));
  }

  function Dialog(p) {
    var s = useState(false), closing = s[0], t = useRef(null), slot = useRef(null);
    useEffect(function () { return function () { clearTimeout(t.current); }; }, []);
    useEffect(function () {
      if (!p.open || !slot.current) return;
      var el = slot.current.querySelector('button, input, select, textarea, [tabindex]:not([tabindex="-1"])');
      if (el) el.focus();
    }, [p.open]);
    function close() {
      if (closing) return; s[1](true);
      t.current = setTimeout(function () { s[1](false); if (p.onClose) p.onClose(); }, 170);
    }
    if (!p.open) return null;
    return h('div', { className: cx('cx-scrim', closing && 'is-closing'), onKeyDown: function (e) { if (e.key === 'Escape') close(); } },
      h('button', { className: 'cx-scrim__hit', 'aria-label': 'Close dialog', tabIndex: -1, onClick: close }),
      h('div', { className: 'cx-scrim__slot', ref: slot, style: p.width ? { '--cx-sheet-w': typeof p.width === 'number' ? p.width + 'px' : p.width } : undefined },
        h(Sheet, Object.assign({}, rest(p, ['open', 'width']), { modal: true, onClose: close }))));
  }

  function AppBar(p) {
    return h('header', { className: 'cx-appbar' },
      h('div', { className: 'cx-appbar__brand' }, h('a', { className: 'cx-brand', href: p.href || '#', 'aria-label': (p.title || 'Citadex Notebook') + ' home' }, h(Logo), h('span', null, p.title || 'Citadex Notebook'))),
      h('div', { className: 'cx-appbar__tabs' }, p.tabs || p.children),
      p.search && h('div', { className: 'cx-appbar__search' }, p.search),
      p.end && h('div', { className: 'cx-appbar__end' }, p.end));
  }

  function Panel(p) {
    var gid = useId();
    var name = String(p.title).toLowerCase();
    var toggle = p.side === 'right' ? 'panel-right' : 'panel-left';
    if (p.collapsed) {
      return h('nav', { className: cx('cx-panel', 'cx-panel--rail', p.side === 'right' && 'cx-panel--right'), 'aria-label': p.title },
        h(IconButton, { icon: toggle, label: 'Expand ' + name, onClick: p.onExpand }),
        (p.rail || []).length > 0 && h('span', { className: 'cx-panel__sep', 'aria-hidden': true }),
        (p.rail || []).map(function (r, i) { return h(IconButton, { key: i, icon: r.icon, label: r.label, onClick: r.onClick }); }));
    }
    return h('section', { className: cx('cx-panel', p.side === 'right' && 'cx-panel--right'), 'aria-labelledby': gid, style: p.width ? { width: p.width, maxWidth: '100%' } : undefined },
      h('div', { className: 'cx-panel__h' },
        h('h2', { className: 'cx-panel__t', id: gid }, p.title),
        (p.actions || p.onCollapse) && h('div', { className: 'cx-panel__acts' }, p.actions,
          p.onCollapse && h(IconButton, { icon: toggle, label: 'Collapse ' + name, onClick: p.onCollapse }))),
      h('div', { className: 'cx-panel__body' }, p.children),
      p.footer && h('div', { className: 'cx-panel__foot' }, p.footer));
  }

  function PanelSection(p) {
    var gid = useId();
    return h('section', { className: 'cx-psec', 'aria-labelledby': p.title ? gid : undefined, 'aria-label': p.title ? undefined : p.label },
      (p.title || p.action) && h('div', { className: 'cx-psec__h' }, p.title && h('h3', { className: 'cx-psec__t', id: gid }, p.title), p.action),
      p.children);
  }

  function NotebookCard(p) {
    return h('article', { className: 'cx-nbcard' },
      h('a', { className: 'cx-cover-link', href: p.href || '#', 'aria-label': 'Open ' + p.title }),
      h('div', { className: 'cx-nbcard__top' }, h(AppIcon, { icon: p.icon, color: p.color }), h(IconButton, { icon: 'more', label: 'Options for ' + p.title, onClick: p.onMenu })),
      h('div', null, h('h3', { className: 'cx-nbcard__t' }, p.title), h('p', { className: 'cx-nbcard__m' }, p.meta)));
  }

  function ProjectArt(p) {
    var k = p.pattern || 'rings', kids;
    if (k === 'tiles') {
      kids = [h('g', { key: 'g', transform: 'rotate(-10 160 90)' }, h('rect', { className: 'cx-art-fill', x: -30, y: 36, width: 400, height: 88 }),
        [0, 68, 136, 204, 272].map(function (x) { return h('rect', { key: x, className: 'cx-art', x: x, y: 52, width: 58, height: 56, rx: 5 }); })),
        h('circle', { key: 'c', className: 'cx-art cx-art--thin', cx: 270, cy: 172, r: 46 })];
    } else if (k === 'arches') {
      kids = [h('path', { key: 1, className: 'cx-art', d: 'M150 214V96a86 86 0 0 1 172 0v118' }), h('path', { key: 2, className: 'cx-art cx-art--thin', d: 'M168 214V100a68 68 0 0 1 136 0v114' }),
        h('rect', { key: 3, className: 'cx-art-fill', x: 118, y: 194, width: 236, height: 20 })];
    } else {
      kids = [22, 42, 62, 82, 102].map(function (r, i) {
        return h('circle', { key: r, className: 'cx-art' + (i > 2 ? ' cx-art--thin' : ''), cx: 238, cy: 92, r: r, strokeDasharray: '140 22', transform: 'rotate(' + (i * 110) + ' 238 92)' });
      }).concat([h('circle', { key: 'c', className: 'cx-art-fill', cx: 238, cy: 92, r: 8 })]);
    }
    return h('svg', { className: 'cx-proj__art', viewBox: '0 0 320 212', preserveAspectRatio: 'xMidYMid slice', 'aria-hidden': true }, kids);
  }

  /* A project: a coloured cover with the notebooks inside it stacked on top. */
  function ProjectCard(p) {
    var bg = tok(p.color || 'project-ocean');
    var count = p.count != null ? p.count : (p.notebooks || []).length;
    var meta = p.meta || (p.updated ? 'Updated ' + p.updated : null);
    return h('article', { className: 'cx-proj', style: { background: bg, '--cx-proj-bg': bg } },
      h(ProjectArt, { pattern: p.pattern }),
      p.href !== undefined && h('a', { className: 'cx-cover-link', href: p.href || '#', 'aria-label': 'Open project ' + p.title }),
      h('div', { className: 'cx-proj__top' },
        h('span', { className: 'cx-proj__count' }, h(Icon, { name: 'book', size: 16 }), count + (count === 1 ? ' notebook' : ' notebooks')),
        h(IconButton, { icon: 'more', label: 'Options for ' + p.title, onClick: p.onMenu })),
      h('div', null,
        h('h3', { className: 'cx-proj__t' }, p.title),
        p.description && h('p', { className: 'cx-proj__d' }, p.description),
        meta && h('p', { className: 'cx-proj__m' }, meta)));
  }

  function ListRow(p) {
    return h('div', { className: 'cx-row' },
      p.href && h('a', { className: 'cx-cover-link', href: p.href, 'aria-label': 'Open ' + p.title }),
      p.leading,
      h('div', { className: 'cx-row__body' }, h('p', { className: 'cx-row__t' }, p.title), p.meta && h('p', { className: 'cx-row__m' }, p.meta)),
      p.trailing && h('div', { className: 'cx-row__trail' }, p.trailing));
  }
  function List(p) { return h('div', { className: 'cx-list', role: p.role }, p.children); }

  function SourceRow(p) {
    return h(Checkbox, { checked: p.checked, defaultChecked: p.defaultChecked !== false, onChange: p.onChange, icon: p.icon || 'markdown', className: 'cx-srcrow' }, p.name);
  }

  function StudioTile(p) {
    return h('button', { type: 'button', className: 'cx-tile', onClick: p.onClick },
      h(AppIcon, { icon: p.icon, color: p.color, size: 'sm' }), h('span', { className: 'cx-tile__l' }, p.label), p.badge && h(Badge, { tone: 'new' }, p.badge));
  }
  function StudioGrid(p) { return h('div', { className: 'cx-tiles' }, p.children); }

  function OutputRow(p) {
    return h('div', { className: cx('cx-out', p.pending && 'is-pending'), 'aria-busy': p.pending ? true : undefined },
      h(AppIcon, { color: p.color, size: 'sm' }, p.pending ? h(Spinner, { size: 16, label: 'Generating' }) : h(Icon, { name: p.icon || 'audio', size: 16 })),
      h('div', { style: { minWidth: 0 } },
        h('div', { className: 'cx-out__t' }, p.title),
        h('div', { className: 'cx-out__m' }, p.pending ? 'Generating · usually a few minutes' : p.meta)),
      h('div', { className: 'cx-out__a' },
        !p.pending && p.playable && h(IconButton, { icon: 'play', label: 'Play ' + p.title, onClick: p.onPlay }),
        h(IconButton, { icon: 'more', label: 'More options for ' + p.title, onClick: p.onMenu })));
  }

  function CardGrid(p) { return h('div', { className: 'cx-cards' }, p.children); }
  function SuggestionGrid(p) { return h('div', { className: 'cx-sugs' }, p.children); }
  function CheckboxGroup(p) { return h('div', { className: 'cx-checks', role: 'group', 'aria-label': p.label }, p.children); }

  function SuggestionCard(p) {
    return h('button', { type: 'button', className: 'cx-sug', onClick: p.onClick }, h('span', null, p.children), h(Icon, { name: 'return' }));
  }

  var api = {
    Icon: Icon, Logo: Logo, AppIcon: AppIcon, Avatar: Avatar, Badge: Badge, Tag: Tag, Kbd: Kbd,
    Button: Button, IconButton: IconButton, Chip: Chip, SegmentedControl: SegmentedControl, Tabs: Tabs, Menu: Menu,
    TextField: TextField, Select: Select, SearchField: SearchField, Checkbox: Checkbox, RadioGroup: RadioGroup, Switch: Switch,
    OptionCards: OptionCards, Slider: Slider, ImagePicker: ImagePicker, Composer: Composer, ResearchBox: ResearchBox, Dropzone: Dropzone,
    Alert: Alert, Toast: Toast, Tooltip: Tooltip, Spinner: Spinner, Progress: Progress, GenerationEstimate: GenerationEstimate, Skeleton: Skeleton, EmptyState: EmptyState,
    Sheet: Sheet, Dialog: Dialog, AppBar: AppBar, Panel: Panel,
    NotebookCard: NotebookCard, ProjectCard: ProjectCard, ProjectArt: ProjectArt, List: List, ListRow: ListRow, SourceRow: SourceRow,
    StudioTile: StudioTile, StudioGrid: StudioGrid, OutputRow: OutputRow, SuggestionCard: SuggestionCard,
    CardGrid: CardGrid, SuggestionGrid: SuggestionGrid, CheckboxGroup: CheckboxGroup,
    PanelSection: PanelSection
  };
  window.Citadex = window.Citadex || {};
  Object.assign(window.Citadex, api);
})();

```
