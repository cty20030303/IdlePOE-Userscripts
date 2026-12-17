// ==UserScript==
// @name         FPOE 玩法整合包
// @namespace    https://poe.faith.wang/
// @version      1.0.0
// @description  夺宝、迷宫、圣所、驱灵、图金与丹宁自动购买、裂隙连续培育、通货一键兑换永战之域并入队、先驱纹章兑换、命运卡批量开启与兑换、涂油效果、战斗地图词缀、商店主动标签和需求武器搜索。测试服仅启用战斗地图词缀。
// @match        https://poe.faith.wang/*
// @match        https://poe-test.faith.wang/*
// @grant        none
// @run-at       document-start
// @noframes
// ==/UserScript==

// 由 node tools/fpoe-pack/build.cjs 生成。安装前请停用对应的单独脚本。
// 1.0.0 十二项功能跟随原版深浅两套主题，实色主按钮统一使用白字。同一时间只允许一项自动任务，后台小窗可停止当前任务或免刷新返回对应玩法。
// 永战之域按每图印记数和开图张数自动选军团，按需兑换印记，先合成再入队，队满留在背包。
// 裂隙按类型和等级连续培育，五换一按角色记住来源与目标类型。
// 先祖秘藏的图金与丹宁支持勾选商品、限价、保留神器、指定次数自动刷新，分别统计本轮和累计收益。
// 欢迎弹窗按服务器列出功能，点「OK」后仅在整合包更新时再次提示。
// 未知的命运卡支持「全部开启」，每批最多 100 张，支持停止和 429 冷却重试。
// 商店技能宝石可按主动、辅助筛选，并搜索名称、标签或需求武器。
// 夺宝奇兵支持自动筛选并连跑契约和蓝图，按优先级领取展柜奖励，统计收益。
// 迷宫直接在已启用的泉水工艺标题后调整执行顺序，保留展开状态。
// 圣所先续开下一场再清理上一场遗物。单条和双条可分别设置词缀和形状，可要求同一件遗物同时命中两组。
// 涂油效果查看原作者：天哪!是GPT大人。
(() => {
'use strict';
// 直接打开商店时，首个商品请求可能早于 DOMContentLoaded。
if (location.hostname !== 'poe-test.faith.wang') {
// 商店增加主动技能标签.user.js · 1.0.0
try {
(() => {
  'use strict';

  const installed = Symbol.for('fpoe.shop-skill-filter');
  if (window[installed]) return;
  window[installed] = true;
  const ACTIVE = '主动';
  const SUPPORT = '辅助';
  const PREFIX = '需求武器：';
  const PLACEHOLDER = '搜索名称/标签/需求武器';
  // 按商店 itemId 对应技能详情的 weaponRequirement，空手取自 allowUnarmed。
  const requirements = new Map();
  for (const [types, ids] of [
    // 2026-12-13 · GET /api/skill/{itemId}?level=1
    ["单手锤、短杖、长杖、双手锤", ["Glacial_Hammer","Holy_Hammers","Holy_Strike"]],
    ["单手斧、单手锤、短杖、长杖、双手斧、双手锤", ["Boneshatter","Frozen_Legion"]],
    ["单手斧、单手锤、短杖、长杖、双手斧、双手锤、空手", ["Earthquake","Earthshatter","Ground_Slam","Sunder","Volcanic_Fissure"]],
    ["单手剑、细剑、单手斧、单手锤、短杖", ["Chain_Hook"]],
    ["单手剑、细剑、单手斧、单手锤、短杖、长杖、双手剑、双手斧、双手锤", ["Heavy_Strike","Leap_Slam"]],
    ["单手剑、细剑、单手斧、单手锤、短杖、长杖、双手剑、双手斧、双手锤、空手", ["Consecrated_Path","Ice_Crash","Infernal_Blow","Smite","Tectonic_Slam"]],
    ["单手剑、细剑、单手斧、盾牌", ["Eviscerate"]],
    ["单手剑、细剑、单手斧、双手剑、双手斧", ["Bladestorm","Cleave","Lacerate","Lancing_Steel","Perforate","Rage_Vortex","Shattering_Steel","Splitting_Steel"]],
    ["单手剑、细剑、双手剑", ["Energy_Blade"]],
    ["盾牌", ["Divine_Blast","Glacial_Shield_Swipe","Shield_Charge","Shield_Crush","Shield_of_Light","Spectral_Shield_Throw","Tempest_Shield"]],
    ["法杖", ["Kinetic_Blast","Kinetic_Bolt","Kinetic_Fusillade","Kinetic_Rain","Power_Siphon","Somatic_Shell"]],
    ["法杖、弓", ["Barrage","Frenzy"]],
    ["弓", ["Artillery_Ballista","Blast_Rain","Blink_Arrow","Burning_Arrow","Caustic_Arrow","Conflagration","Electric_Arrow","Ensnaring_Arrow","Explosive_Arrow","Ice_Shot","Lightning_Arrow","Mirror_Arrow","Piercing_Shot","Puncture","Rain_of_Arrows","Scourge_Arrow","Shrapnel_Ballista","Siege_Ballista","Snipe","Split_Arrow","Storm_Rain","Thunderstorm","Tornado_Shot","Toxic_Rain_Gem"]],
    ["空手", ["Explosive_Concoction","Poisonous_Concoction"]],
    ["长杖", ["Mana-Infused_Staff"]],
    ["长杖、双手锤", ["Sweep"]],
    ["爪、匕首", ["Cobra_Lash","Pestilent_Strike","Venom_Gyre"]],
    ["爪、匕首、单手剑、细剑", ["Blade_Flurry","Blade_Trap","Reave","Whirling_Blades"]],
    ["爪、匕首、单手剑、细剑、单手斧、单手锤、短杖", ["Swordstorm"]],
    ["爪、匕首、单手剑、细剑、单手斧、单手锤、短杖、双手斧", ["Dual_Strike"]],
    ["爪、匕首、单手剑、细剑、单手斧、单手锤、短杖、长杖、双手剑、双手斧、双手锤", ["Charged_Dash","Double_Strike","Flicker_Strike","Frost_Blades","Lightning_Strike","Molten_Strike","Spectral_Helix","Spectral_Throw","Static_Strike","Vigilant_Strike","Wild_Strike"]],
    ["爪、匕首、单手剑、细剑、单手斧、单手锤、短杖、长杖、双手剑、双手斧、双手锤、空手", ["Crushing_Fist","Cyclone","Dominating_Blow","Elemental_Hit"]],
    ["爪、匕首、单手剑、细剑、双手剑", ["Viper_Strike"]],
  ]) {
    for (const id of ids) requirements.set(id, types);
  }
  function weaponText(item) {
    const rule = item.weaponRequirement;
    if (rule === undefined) return requirements.get(item.itemId);
    const types = Array.isArray(rule?.types) ? [...rule.types] : [];
    if (rule?.allowUnarmed) types.push('空手');
    return types.join('、');
  }
  const FILTER = '.skill-filter-tags';
  const TAG = '.ant-tag-checkable';
  const CHECKED = 'ant-tag-checkable-checked';
  const isShopPage = () => /^\/shop\/?$/.test(location.pathname);

  // 让商店自己计算标签数量、组合筛选和空结果，并渲染原生标签样式。
  const originalFetch = window.fetch;
  window.fetch = async function (input, options) {
    const response = await originalFetch.apply(this, arguments);
    if (!isShopPage() || !response.ok || (options?.method ?? input?.method ?? 'GET').toUpperCase() !== 'GET') {
      return response;
    }

    const url = new URL(input?.url ?? input, location.href);
    if (url.origin !== location.origin || url.pathname !== '/api/shop') return response;

    const readJson = response.json.bind(response);
    response.json = async () => {
      const result = await readJson();
      if (!result?.success || !Array.isArray(result.data)) return result;

      for (const item of result.data) {
        if (item?.type !== 1) continue;
        const tags = Array.isArray(item.tags) ? [...item.tags] : [];
        if (!tags.includes(SUPPORT) && !tags.includes(ACTIVE)) tags.push(ACTIVE);
        // 原版关键词在名称、ID、tags 中取并集，再与勾选标签取交集。
        // 仅在本次商店响应里补充检索文本，不修改购买使用的 ID、名称或价格。
        const weapons = weaponText(item);
        if (weapons && !tags.includes(PREFIX + weapons)) tags.push(PREFIX + weapons);
        item.tags = tags;
      }
      return result;
    };
    return response;
  };

  const getLabel = (tag) => tag.textContent.trim().replace(/\s+\d+$/, '');
  const findTag = (filter, label) => Array.from(filter.querySelectorAll(TAG))
    .find((tag) => getLabel(tag) === label);

  const syncShop = () => {
    if (!isShopPage()) return;
    const search = document.querySelector('.skill-filter .shop-search input, .skill-filter input.shop-search, .skill-filter input[placeholder="搜索名称/标签"]');
    if (search && search.placeholder !== PLACEHOLDER) search.placeholder = PLACEHOLDER;
    const filter = document.querySelector(FILTER);
    if (!filter) return;

    // 检索文本不占用原版标签栏和宝石卡片的空间。
    for (const tag of document.querySelectorAll('.skill-filter-tags .ant-tag-checkable, .shop-container .item-tags > .ant-tag')) {
      if (tag.textContent.trim().startsWith(PREFIX) && tag.style.display !== 'none') {
        tag.style.display = 'none';
      }
    }
    const support = findTag(filter, SUPPORT);
    const active = findTag(filter, ACTIVE);
    if (support && active && support.previousElementSibling !== active) support.before(active);
  };

  new MutationObserver(records => {
    if (!isShopPage()) return;
    for (const record of records) {
      if (record.target.closest?.('.skill-filter,.shop-container') ||
          [...record.addedNodes].some(node => node.matches?.('.skill-filter,.shop-container') ||
            node.querySelector?.('.skill-filter,.shop-container'))) {
        syncShop();
        break;
      }
    }
  }).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['placeholder'] });
  syncShop();

  document.addEventListener('click', (event) => {
    if (!isShopPage() || !(event.target instanceof Element)) return;
    const tag = event.target.closest(`${FILTER} ${TAG}`);
    if (!tag || tag.classList.contains(CHECKED)) return;

    const label = getLabel(tag);
    if (label !== ACTIVE && label !== SUPPORT) return;
    const opposite = findTag(tag.closest(FILTER), label === ACTIVE ? SUPPORT : ACTIVE);
    if (opposite?.classList.contains(CHECKED)) opposite.click();
  }, true);
})();
} catch (error) {
  console.error('[玩法整合包] FPOE 商店主动技能标签 初始化失败', error);
}
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountPack, {once:true});
else mountPack();

function mountPack() {
if (document.getElementById('fpoe-pack-theme')) return;
const packStyle = document.createElement('style');
packStyle.id = 'fpoe-pack-theme';
packStyle.textContent = `
/* 颜色取自游戏的主题变量。游戏先加载脚本再加载样式时，使用同主题的后备色。 */
body {
  --fp-scheme: dark;
  --fp-bg: var(--bg1, #1b1b1b);
  --fp-text: var(--main-text-color, #a38b63cc);
  --fp-muted: var(--grey-color, silver);
  --fp-line: var(--border-color, #303030);
  --fp-stroke: var(--border-type, solid);
  --fp-field: #141414;
  --fp-accent: var(--primary-active-color, #e63946);
  --fp-link: var(--blue-color, #88f);
  --fp-success: var(--success-color, #46a239);
  --fp-danger: var(--error-color, #e63946);
  --fp-shadow: 0 3px 12px color-mix(in srgb, var(--shadow-color, #1b1b1b) 65%, transparent);
}
body.light {
  --fp-scheme: light;
  --fp-bg: var(--bg1, whitesmoke);
  --fp-text: var(--main-text-color, #1b1b1b);
  --fp-muted: var(--grey-color, #333);
  --fp-line: var(--border-color, #bbb);
  --fp-stroke: var(--border-type, dashed);
  --fp-field: #fff;
  --fp-accent: var(--primary-active-color, #6464ff);
  --fp-link: var(--blue-color, #6464ff);
  --fp-success: var(--success-color, #286b22);
}
:is(.fp-panel,.fp-settings,.fp-notice,.fp-danger,.fpoe-card-batch,#fpoe-pack-progress) {
  color-scheme: var(--fp-scheme);
}
:is(.fp-panel,.fp-settings,.fp-notice) {
  --fp-divider: var(--league-border-subtle, var(--fp-line));
  --fp-alt: var(--league-surface-alt, color-mix(in srgb, var(--fp-text) 4%, var(--fp-bg)));
  --fp-hover: var(--league-row-hover, color-mix(in srgb, var(--fp-text) 6%, transparent));
  box-sizing: border-box;
  color: var(--fp-text);
  font-size: 13px;
  line-height: 1.5;
  font-variant-numeric: tabular-nums;
  text-align: left;
  overflow-wrap: anywhere;
  min-width: 0;
  max-width: 100%;
}
.fp-panel, details.fp-settings {
  border: 1px var(--fp-stroke) var(--fp-line);
  background: var(--league-surface, var(--fp-bg));
  border-radius: 6px;
  padding: 10px 12px;
  container-type: inline-size;
}
.fp-panel {
  display: grid;
  grid-template-columns: minmax(0,1fr);
  gap: 8px;
}
#fpoe-heist-assistant { margin-bottom: 10px }
.legion-domain > .fp-legion {
  grid-column: 1/-1;
  margin-top: 6px;
  padding: 8px 0 0;
  border: 0;
  border-radius: 0;
  border-top: 1px var(--fp-stroke) var(--fp-divider);
  background: transparent;
  color: var(--fp-muted);
  gap: 5px;
}
.fp-legion .fp-legion-line, .fp-legion .fp-legion-count, .fp-legion label {
  display: flex; align-items: center; gap: 7px; white-space: nowrap;
}
.fp-legion .fp-legion-line { flex-wrap: wrap; gap: 8px 16px }
.fp-legion-count span { display: inline-flex; gap: 3px }
.fp-legion .fp-legion-count button {
  border-radius: 4px;
  width: 30px;
  padding: 0;
  color: var(--fp-muted);
  font-variant-numeric: tabular-nums;
}
.fp-legion .fp-legion-count button[aria-pressed=true] {
  border-color: var(--fp-accent);
  background: color-mix(in srgb, var(--fp-accent) 17%, var(--fp-field));
  font-weight: bold;
}
.fp-legion .fp-legion-count button:enabled:hover { border-color: var(--fp-accent) }
.fp-legion .fp-legion-line input[type=number] { width: 62px; padding-inline: 5px; color: var(--fp-muted); text-align: center }
.fp-legion .fp-legion-line :is(button,input) { min-height: 28px }
.fp-legion .fp-legion-line > button { min-width: 82px }
@container (max-width: 480px) {
  .fp-legion .fp-legion-count { flex-basis: 100%; justify-content: space-between }
  .fp-legion .fp-legion-line { justify-content: space-between; gap: 7px }
  .fp-legion .fp-legion-line :is(button,input) { min-height: 32px }
  .fp-legion .fp-legion-count button { width: clamp(28px, 12cqi, 38px) }
}
.breach-page .breach-action-cell:has(.fp-birth) { gap: 6px }
.breach-page .fp-birth { white-space: nowrap; cursor: pointer }
.breach-page .fp-birth:disabled { cursor: not-allowed }
.breach-page .fp-breach-progress {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  color: var(--fp-muted);
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}
.fp-breach-progress button[hidden] { display: none !important }
@media (max-width: 540px) {
  .breach-page .breach-row:has(.fp-birth) {
    grid-template-areas: "icon name name count" "level level cost cost" "action action action action";
  }
}
.fp-panel.fp-merchant {
  background: transparent;
  border: 0;
  border-bottom: 1px var(--fp-stroke) var(--fp-divider);
  border-radius: 0;
  padding: 4px 0 8px;
  align-self: start;
  gap: 6px;
}
.fp-merchant :is(.fp-trade-bar,.fp-trade-limits,.fp-trade-head) {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 10px;
  justify-content: space-between;
}
.fp-merchant :is(label,.fp-trade-bar button) { white-space: nowrap }
.fp-merchant label { display: inline-flex; gap: 5px; align-items: center }
.fp-merchant input[type=number] { width: 7ch }
.fp-merchant input[type=checkbox] { margin: 0 }
.fp-merchant [data-options][aria-expanded=true] { border-color: var(--fp-accent) }
.fp-merchant fieldset {
  min-inline-size: 0; margin: 0; border: 0; padding: 4px 0; display: grid; gap: 8px;
}
.fp-merchant .fp-trade-list {
  display: grid;
  grid-template-columns: repeat(auto-fit,minmax(min(124px,100%),1fr));
  gap: 6px;
  max-height: 180px;
  overflow: auto;
  padding: 6px;
  background: var(--fp-alt);
  border-radius: 4px;
}
.fp-merchant .fp-trade-list label:has(:disabled) { opacity: .58 }
.fp-merchant [data-trade-overview] { margin-top: 6px; line-height: 1.7 }
.fp-trade-table { max-height: 210px; overflow: auto; font-variant-numeric: tabular-nums }
.fp-trade-table table { width: 100%; border-collapse: collapse; color: inherit; font-size: 13px }
.fp-trade-table :is(td,th) {
  text-align: right; padding: 4px 5px; white-space: nowrap;
  border-bottom: 1px var(--fp-stroke) var(--fp-divider);
}
.fp-trade-table :is(td,th):first-child { text-align: left; white-space: normal }
.fp-trade-table th { position: sticky; top: 0; background: var(--fp-bg); font-weight: 600 }
.fp-trade-table td { color: var(--fp-muted) }
.fp-trade-table td:nth-child(2) { color: var(--currency-color, var(--fp-text)); font-weight: 600 }
.fp-trade-table tr:hover { background: var(--fp-hover) }
.expedition-merchant[data-fp-trading] :is(.expedition-reroll-btn,.expedition-row button,.expedition-exchange button) {
  opacity: .5; cursor: not-allowed;
}
#fpoe-pack-welcome:not([open]) { display: none }
#fpoe-pack-welcome {
  width: min(508px, calc(100vw - 28px));
  grid-template-rows: auto auto minmax(0, 1fr) auto;
  max-height: calc(100dvh - 28px);
  margin: auto;
  padding: 18px 20px;
  gap: 12px;
  box-shadow: var(--fp-shadow);
  font-size: 14px;
  overflow: auto;
}
#fpoe-pack-welcome::backdrop { background: rgb(0 0 0 / 45%) }
#fp-welcome-title { margin: 0; font-size: 18px; font-weight: 600; color: inherit }
#fpoe-pack-welcome dl {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  gap: 8px 16px;
  margin: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
}
#fpoe-pack-welcome dt { font-weight: 600 }
#fpoe-pack-welcome dd { margin: 0; color: var(--fp-muted); font-size: inherit; text-wrap: balance }
.fp-welcome-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 10px;
  padding-top: 14px;
  border-top: 1px var(--fp-stroke) var(--fp-divider);
}
.fp-welcome-actions span { margin-right: auto; color: var(--fp-muted); font-size: 12px }
#fpoe-pack-welcome button { min-width: 76px; min-height: 30px }
@media (max-width: 450px) {
  #fpoe-pack-welcome { padding: 14px; font-size: 13px; gap: 9px }
  #fpoe-pack-welcome dl { gap: 8px 10px }
}
.fpoe-precursor-batch { margin-top: 8px }
.fp-panel > .fp-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px 10px;
  min-height: 31px;
  padding-bottom: 6px;
  box-sizing: border-box;
  border-bottom: 1px var(--fp-stroke) var(--fp-divider);
}
.fp-panel .fp-heading h2 {
  margin: 0;
  font: inherit;
  font-size: 14px;
  line-height: 1.4;
  font-weight: 600;
  color: var(--fp-text);
}
.fp-heading .fp-stop { flex: none }
body :is(.fp-panel,.fp-settings) [hidden] { display: none !important }
body :is(.fp-panel,.fp-settings) :is(div,fieldset,label,li) { min-width: 0 }
body :is(.fp-panel,.fp-settings) :is(fieldset,td,th) { border-color: var(--fp-line) }
:is(.fp-panel,.fp-settings) :is(.league-muted,dd,.fra-muted,.fra-empty,[data-summary]) {
  color: var(--fp-muted); font-size: 12px;
}
:is(.fp-panel,.fp-settings) p { margin: 0 }

/* 原生 Ant 样式优先。没有加载组件样式的页面沿用同一套主题变量。 */
@layer fpoe-pack-fallback {
  :where(.fp-panel,.fp-settings,#fpoe-pack-progress) :where(button,select,input:not([type=checkbox],[type=radio])),
  button:is(.fp-danger,.fpoe-card-batch) {
    box-sizing: border-box;
    min-height: 24px;
    padding: 1px 7px;
    border: 1px var(--fp-stroke) var(--fp-line);
    border-radius: 4px;
    background: var(--fp-field);
    color: var(--fp-text);
    font: inherit;
    font-size: 13px;
    line-height: 1.5;
  }
  :is(.fp-panel,.fp-settings,#fpoe-pack-progress) button, button:is(.fp-danger,.fpoe-card-batch) { cursor: pointer }
  .fp-panel button.ant-btn-primary:enabled, .breach-page button.fp-birth:enabled {
    /* 保持原版主按钮白字，防止后加载的页面样式把正文颜色套到实色按钮上。 */
    color: var(--dark-text-color, #fff) !important;
    -webkit-text-fill-color: currentColor !important;
    background: var(--fp-accent);
    border-color: transparent;
  }
  :is(.fp-panel,#fpoe-pack-progress) button.ant-btn-dangerous, button.fp-danger.ant-btn {
    color: var(--fp-danger); border-color: currentColor;
  }
  :is(.fp-panel,.fp-settings) button.ant-btn-default:not(.ant-btn-dangerous):enabled:hover, button.fpoe-card-batch:enabled:hover {
    border-color: var(--fp-accent); color: var(--fp-accent);
  }
  .fp-panel button.ant-btn-primary:enabled:hover { filter: brightness(1.1) }
  :is(.fp-panel,.fp-settings,#fpoe-pack-progress) :disabled, button:is(.fp-danger,.fpoe-card-batch):disabled {
    opacity: .5; cursor: not-allowed;
  }
}
:is(.fp-panel,.fp-settings) :is(button,input,select) { min-width: 0; max-width: 100% }
:is(.fp-panel,.fp-settings) :is(select,input) { width: auto }
:is(.fp-panel,.fp-settings) input:is([type=checkbox],[type=radio]) { accent-color: var(--fp-accent); vertical-align: middle }
:is(.fp-panel,.fp-settings) select { text-overflow: ellipsis }
:is(.fp-panel,.fp-settings,#fpoe-pack-progress) :focus-visible { outline: 2px solid var(--fp-accent); outline-offset: 2px }
details.fp-settings { padding: 6px 10px }
:is(.fp-panel,.fp-settings) summary { color: var(--fp-text); cursor: pointer }
.fp-panel > details, .fp-panel [data-mode] > details {
  border-top: 1px var(--fp-stroke) var(--fp-divider);
  margin: 0 !important;
  padding: 0 !important;
}
.fp-panel > div:empty { display: none }
.fp-panel [data-mode] > details { margin-top: 8px !important }
:is(.fp-panel > details,.fp-panel [data-mode] > details,details.fp-settings) > summary {
  font-weight: 500;
  padding: 7px 0 0;
  line-height: 1.5;
}
details.fp-settings > summary { padding: 0 }
:is(.fp-panel > details,.fp-panel [data-mode] > details,details.fp-settings)[open] > summary {
  font-weight: 600; padding-bottom: 6px;
}
:is(.fp-panel,.fp-settings) summary:hover { background: var(--fp-hover) }
.fp-panel [role=status]:not(:empty), output.fp-notice:not(:empty) {
  display: block;
  flex-basis: 100%;
  color: var(--fp-muted);
  font-size: 12px;
  box-sizing: border-box;
}
body .fp-panel :is([role=status],output,.fra-muted):empty { display: none }
.fp-panel :is(.fpoe-heist-controls,.fra-bar,.precursor-controls,.fra-actions) {
  display: flex; flex-wrap: wrap; gap: 8px; align-items: center;
}
.fp-panel .fpoe-heist-controls label { display: inline-flex; align-items: center; gap: 6px }
.fp-panel .fpoe-heist-controls input[type=number] { width: 12ch }

#fpoe-pack-progress, #fpoe-pack-busy {
  position: fixed;
  right: max(12px,env(safe-area-inset-right));
  z-index: 1050;
  width: min(350px,calc(100vw - 24px));
  box-sizing: border-box;
  background: var(--fp-bg);
  color: var(--fp-text);
  font: 13px/1.5 Avenir,Helvetica,Arial,sans-serif;
  border: 1px var(--fp-stroke) var(--fp-line);
  border-radius: 6px;
  text-align: left;
  margin: 0;
  box-shadow: var(--fp-shadow);
}
#fpoe-pack-busy { top: 16px; padding: 10px 12px; border-color: var(--fp-danger) }
#fpoe-pack-progress {
  bottom: max(12px,env(safe-area-inset-bottom));
  height: min(106px,calc(100dvh - 24px));
  display: grid;
  grid-template-columns: minmax(0,1fr) auto;
  grid-template-rows: auto minmax(0,1fr);
  gap: 7px;
  padding: 9px 12px;
  overflow: hidden;
}
#fpoe-pack-progress .fp-heading {
  grid-column: 1 / -1;
  display: flex; align-items: center; justify-content: space-between;
  padding-bottom: 6px; border-bottom: 1px var(--fp-stroke) var(--fp-line);
}
#fpoe-pack-progress strong { color: var(--fp-text); font-size: 14px; font-weight: 600; white-space: nowrap }
#fpoe-pack-progress :is(.fp-stop,.fp-return) { width: 92px; height: 24px; padding: 0 4px }
#fpoe-pack-progress .fp-return { align-self: end }
#fpoe-pack-progress .fp-return[hidden] { display: none !important }
#fpoe-pack-progress .fp-message {
  color: var(--fp-muted); font-size: 12px; white-space: pre-line; overflow: auto;
  overflow-wrap: anywhere; scrollbar-width: thin; font-variant-numeric: tabular-nums;
}
.fp-panel [data-gear-settings] fieldset {
  display: grid; grid-template-columns: repeat(auto-fit,minmax(min(100%,220px),1fr)); gap: 6px 18px;
}
.fp-panel [data-gear-settings] label { justify-content: space-between }
.fp-panel [data-gear-settings] input[data-affix] { width: 9ch }
.fp-panel [data-gear-settings] p { color: var(--fp-muted) }
.fp-panel [data-earnings-rows] {
  display: grid; grid-template-columns: repeat(auto-fit,minmax(min(100%,180px),1fr));
  gap: 4px 14px; max-height: 240px; overflow: auto;
}
.fp-panel [data-earnings-rows] ul { margin: 4px 0 0; padding-left: 1.5em }
#fpoe-heist-assistant fieldset { border: 0; padding: 6px 0 0; margin: 0 }
.fp-panel [data-type-filter] { overflow-wrap: anywhere }
.fp-panel [data-type-options] {
  display: grid; grid-template-columns: repeat(auto-fill,minmax(112px,1fr));
  gap: 7px 12px; margin: 8px 0;
}
.fp-panel [data-type-options] label { display: flex; align-items: center; gap: 6px; cursor: pointer }
.fp-panel [data-replica-list] {
  display: grid; grid-template-columns: repeat(auto-fit,minmax(min(100%,220px),1fr));
  gap: 4px 12px; max-height: min(42vh,360px); overflow: auto; margin: 7px 0 12px;
}
.fp-panel [data-currency-heading] {
  grid-column: 1 / -1; padding: 5px 4px;
  color: var(--fp-text); border-bottom: 1px var(--fp-stroke) var(--fp-divider);
}
.fp-panel [data-replica-list] > div { display: flex; align-items: center; justify-content: space-between; gap: 6px; padding: 1px 4px }
body .fp-panel input[data-replica-rank] { width: 7ch; padding: 2px 4px; text-align: right }
.fp-panel #fpoe-sanctum-resource-guide dd { margin: 0 0 6px }
.fp-panel #fpoe-sanctum-resource-guide dt { font-weight: 650 }
.fp-panel .precursor-materials { display: grid; gap: 8px; grid-template-columns: repeat(3,minmax(0,1fr)) }
.fp-panel .precursor-controls { align-items: end }
.fpoe-precursor-batch.fp-panel label { display: grid; gap: 4px }
.fpoe-precursor-batch.fp-panel input { width: 76px }
.fpoe-precursor-batch.fp-panel output { display: block; margin: 0; color: var(--fp-muted) }

.fp-panel .fra-bar input[type=search] { width: 16em }
.fp-panel :is(.fra-muted,.fra-reward,.fra-corpse-variants,.fra-tier) { font-size: 12px; color: var(--fp-muted) }
.fp-panel :is(.fra-list,.fra-corpse-variants) { margin: 0; list-style: none; padding: 0 }
.fp-panel .fra-list { max-height: min(65dvh,50rem); overflow: auto }
.fp-panel .fra-list :is(h3,h4) { margin: 0; font-size: 13px; color: var(--fp-text); padding: 6px 4px }
.fp-panel .fra-list h3 { background: var(--fp-alt); padding-left: 9px }
.fp-panel .fra-list h4 { color: var(--fp-text) }
.fp-panel .fra-corpse-variants li { display: grid; grid-template-columns: 6.5em minmax(0,1fr) auto; gap: 4px; padding: 3px }
.fp-panel .fra-corpse-current { color: var(--fp-text); background: var(--fp-alt); border-radius: 4px }
.fp-panel .fra-corpse-source { color: var(--fp-link); text-decoration: underline; white-space: nowrap }
.fp-panel .fra-row {
  display: grid; grid-template-columns: minmax(0,1fr) minmax(10rem,24%) auto; align-items: start;
  gap: 6px 12px; border-top: 1px var(--fp-stroke) var(--fp-divider); padding: 9px 4px;
}
.fp-panel .fra-row:hover, .fp-panel [data-replica-list] > div:hover { background: var(--fp-hover) }
.fp-panel .fra-offer { display: grid; gap: 4px; padding: 6px 0 }
.fp-panel .fra-offer + .fra-offer { border-top: 1px var(--fp-stroke) var(--fp-divider) }
body .fp-panel strong.fra-unique { color: var(--unique-color,#af6025) }
.fp-panel .fra-tier { display: inline-block; margin-inline-start: 6px; font-weight: 700 }
.fp-panel .fra-tier-0 { color: var(--fp-danger) }
.fp-panel .fra-tier-1 { color: var(--currency-color, #ffba00) }
.fp-panel .fra-empty { padding: 8px 0 }
@container (max-width: 640px) {
  .fp-panel .fra-row { grid-template-columns: minmax(0,1fr) }
  .fp-panel .fra-bar input[type=search] { flex: 1 1 14em }
  .fp-panel .precursor-materials { grid-template-columns: minmax(0,1fr) }
  .fp-panel .precursor-materials label { grid-template-columns: 3em minmax(0,1fr); align-items: center }
}
@container (max-width: 440px) {
  .fp-panel .precursor-controls { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)) }
  .fp-panel .precursor-controls label { grid-column: span 2; display: flex; align-items: center; justify-content: space-between }
  .fp-panel .precursor-controls .precursor-start { grid-column: span 2 }
  .fp-panel [data-mode] > div.fpoe-heist-controls { justify-content: space-between }
  .fp-panel [data-mode] > div.fpoe-heist-controls label { flex: 1 }
  .fp-panel [data-mode] > div.fpoe-heist-controls input[type=number] { flex: 1; width: 8ch }
  .fp-panel [data-mode=contracts] > div.fpoe-heist-controls {
    display: grid;
    grid-template-columns: repeat(2,minmax(0,1fr));
  }
  .fp-panel [data-mode=contracts] label:has([data-auto-blueprints]) { grid-column: 1 }
  .fp-panel [data-contract-cleanup] > span { grid-column: 1 / -1 }
  .fp-panel [data-contract-maps] > *, .fp-panel [data-contract-gems] > * { grid-column: 1 / -1 }
  .fp-panel [data-contract-cleanup] label { min-width: 0 }
  .fp-panel [data-mode=contracts] [data-start] { justify-self: end }
  .fp-panel [data-replica-details] input[type=search] { flex: 1 1 100% }
  .fp-panel .fra-corpse-variants li { grid-template-columns: 1fr auto }
  .fp-panel .fra-corpse-variants li > :nth-child(2) { grid-area: 2/1/3/3 }
}

/* 涂油卡片及通知保留单版定位和显隐规则。 */
html body:is(.light,:not(.light)) :is(.idlepoe-anoint-effect-card,.idlepoe-anoint-equipment-effect,.fpoe-card-batch-notice) {
  background: var(--fp-bg); color: var(--fp-text); border-color: var(--fp-line); border-radius: 7px;
  box-shadow: var(--fp-shadow);
}
html body:is(.light,:not(.light)) :is(.idlepoe-anoint-effect-card__name,.idlepoe-anoint-equipment-effect__name) { color: var(--fp-text) }
html body:is(.light,:not(.light)) :is(.idlepoe-anoint-effect-card__line,.idlepoe-anoint-equipment-effect__line) { color: var(--fp-text) }
html body:is(.light,:not(.light)) :is(.idlepoe-anoint-effect-card__reminder,.idlepoe-anoint-effect-card__status,.idlepoe-anoint-equipment-effect__reminder) { color: var(--fp-muted) }
body #fpoe-map-effects {
  --bg: var(--fp-bg); --edge: var(--fp-line); --gold: var(--bright-text-color,var(--fp-text)); --muted: var(--fp-muted);
  --red: var(--fp-danger); --green: var(--fp-success); --blue: var(--fp-link);
  color: var(--fp-text); color-scheme: var(--fp-scheme);
}
`;
document.head.append(packStyle);

// FPOE战斗地图词缀.user.js · 1.0.0
try {
(() => {
  'use strict';
  if (document.getElementById('fpoe-map-effects')) return;
  const host = document.createElement('aside');
  host.id = 'fpoe-map-effects';
  host.hidden = true;
  // 词缀占用战斗统计网格的整行，保留原生卡片布局。
  const root = host.attachShadow({mode:'open'});
  root.innerHTML = `<style>
    :host{--bg:var(--main-bg-color,#202020);--edge:var(--border-color,#414141);--muted:#b5b5b5;--gold:#dac6a1;--green:#a4caba;--red:#deb4ac;--blue:#afc5da;
      display:block;grid-column:1/-1;min-width:0;margin-top:4px;text-align:left;font:13px/1.55 system-ui;color:var(--main-text-color,#dedede);color-scheme:dark}
    :host(.light){--bg:var(--main-bg-color,#fff);--edge:var(--border-color,#dedede);--muted:#646972;--gold:#806334;--green:#386956;--red:#92524d;--blue:#456783;color:var(--main-text-color,#343434);color-scheme:light}
    :host([hidden]),[hidden]{display:none!important}
    section{display:flex;flex-direction:column;max-height:var(--map-height,42vh);box-sizing:border-box;background:var(--bg);border:1px solid var(--edge);border-radius:5px;overflow:hidden}
    header{display:flex;flex:none;gap:4px;align-items:center;padding:6px 8px;background:#8881;border-bottom:1px solid var(--edge)}
    strong{flex:1;min-width:0;color:var(--gold);white-space:nowrap;text-overflow:ellipsis;overflow:hidden}
    button{cursor:pointer;color:inherit;font:inherit;font-size:12px;background:var(--bg);border:1px solid var(--edge);border-radius:4px;padding:2px 5px;white-space:nowrap}
    button:hover{background:#8882}
    main{min-height:0;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:var(--edge) transparent;padding:4px 10px 10px;box-sizing:border-box;font-variant-numeric:tabular-nums}
    h4,summary{color:var(--gold);margin:8px 0 3px;font-size:13px}
    summary{cursor:pointer}div{padding:2px 0;overflow-wrap:anywhere}
    .note{color:var(--muted);font-size:12px}.gain{color:var(--green)}.risk{color:var(--red)}.play{color:var(--blue)}
    .affix,.affix>div{padding:0}
    .affix+.affix{margin-top:9px;border-top:1px solid var(--edge);padding-top:6px}
    .source{color:var(--gold);font-size:12px;font-weight:600}
    .contribution{color:var(--green);font-size:12px}
    .total{display:flex;justify-content:space-between;flex-wrap:wrap;gap:0 5px;color:var(--muted);font-size:12px}
    .total b{color:var(--green);font-size:13px}
    </style><section><header><strong>地图词缀</strong><button title="切换原值与加成对比">估算</button><button>刷新</button><button>收起</button></header><main></main></section>`;
  const title = root.querySelector('strong'), body = root.querySelector('main');
  const syncTheme = () => host.classList.toggle('light',document.body.classList.contains('light'));
  new MutationObserver(syncTheme).observe(document.body,{attributes:true,attributeFilter:['class']});
  syncTheme();
  const [toggle, refresh, fold] = root.querySelectorAll('button');
  let raw = false, data, passives, formats, nodes, lastMap;
  let panel, arena;
  function fit() {
    if (!host.isConnected || host.hidden) return;
    const box = host.getBoundingClientRect(), stage = arena?.getBoundingClientRect();
    const height = stage && box.left >= stage.right-1
      ? Math.max(160,Math.floor(stage.bottom-box.top))
      : Math.max(180,Math.floor(innerHeight*0.42));
    host.style.setProperty('--map-height',height+'px');
  }
  const resize = new ResizeObserver(fit);
  function mount() {
    const scope = watchId() ? document.querySelector('.watch-battle') : onBattle() && !document.querySelector('.watch-page') ? document : null;
    const target = scope?.querySelector('.battle-stage > .dps-panel, .container > .dps-panel');
    if (!target) {
      resize.disconnect();
      panel=arena=null;
      host.remove();
      return false;
    }
    const scene = target.closest('.battle-stage')?.querySelector('.arena-panel');
    if (target!==panel || scene!==arena || host.parentNode!==target) {
      resize.disconnect();
      panel=target;
      arena=scene;
      panel.append(host);
      resize.observe(panel);
      if (arena) resize.observe(arena);
      fit();
    }
    return true;
  }
  window.addEventListener('resize',fit);
  fold.onclick = () => {
    body.hidden = !body.hidden;
    refresh.hidden = body.hidden || limited;
    toggle.hidden = body.hidden || !data?.active?.map;
    fold.textContent = body.hidden ? '展开' : '收起';
  };
  toggle.onclick = () => { raw = !raw; render(); };
  function line(text,cls='',tag='div',parent=body) {
    const el = document.createElement(tag);
    el.textContent = text;
    el.className = cls;
    parent.append(el);
    return el;
  }
  const heading = text => line(text,'','h4');
  const threadNames = ['深渊','猎魔','背叛者','菌潮','裂隙','先祖秘藏','穿越','军团','驱灵仪式','致命贪婪'];
  function threadText({currencyType,count}) {
    const tier = count>=8 ? 3 : count>=6 ? 2 : count>=3 ? 1 : 0;
    const bonus = {
      252: '额外巨坑 +'+tier,
      257: '残骸额外后缀溢出几率 +'+[0,15,30,50][tier]+'%',
      258: '穿越怪物群规模 +'+[0,20,30,40][tier]+'%',
      259: '额外军团石碑 +'+tier,
      261: '试炼稀有怪数量 +'+(tier===3?30:15)+'%'+(tier>=2?'，奖励按多完成一轮计算':'')
    }[currencyType];
    return (threadNames[currencyType-252] || '#'+currencyType)+'丝线 ×'+count+(tier && bonus?' · '+bonus:'');
  }
  const rewards = {fine:'通货',generic:'随机物品',timeless:'军团',singular:'传奇物品',thaumaturge:'宝石',blacksmith:'武器',armoursmith:'护甲',jeweller:'饰品',abyssal:'深渊',whispering:'精华',skittering:'丝线',blighted:'菌潮',cartographer:'地图',fossilised:'化石',diviner:'命运卡'};
  function gameplay(a) {
    const out = [];
    const influence = {eater_of_worlds:'蓝王影响',searing_exarch:'红王影响',maven:'贤主见证'}[a.influence];
    if (influence) out.push(influence);
    const c = a.kiracCraft;
    if (c?.applied && c.applied !== 'none') out.push((c.requested!==c.applied && c.requestedName ? c.requestedName+' → ':'')+c.appliedName+' · '+(c.description||c.shortEffect||''));
    for (const t of a.threads||[]) if (t.count) out.push(threadText(t));
    for (const v of a.threadTransformations||[]) out.push([v.name,v.description].filter(Boolean).join(' · '));
    const orbs = a.map.deliriumOrbs || a.map.delirium_orbs || [];
    const fog = a.map.deliriumPercent || a.map.delirium_percent || Math.min(orbs.length,5)*20;
    if (fog) out.push('雾魇 '+fog+'% '+orbs.map(id=>rewards[String(id).replace(/^delirium_/,'')]||id).join('、'));
    if (a.ritualVesselCount) out.push('浸血法器 ×'+a.ritualVesselCount);
    if (out.length) { heading('玩法与影响'); out.forEach(t=>line(t,'play')); }
  }
  function describe(id,values) {
    try {
      const template = document.createElement('template');
      template.innerHTML = formats[id](values.slice());
      return [template.content.textContent.trim(),template.content.querySelector('.r-danger')?'risk':'gain'];
    } catch { return ['Magic '+id+' · '+values.join(' / '),'note']; }
  }
  const array = v => Array.isArray(v)?v:[v];
  const sum = v => array(v).reduce((total,n)=>total+(Number(n)||0),0);
  const num = n => Number(n.toFixed(4));
  const pct = n => (n>0?'+':'')+num(n)+'%';
  const mult = percent => '×'+num(1+percent/100);
  // 只合并同一描述中的加成数值，保留阶级、触发条件和概率的上下文。
  function passiveTotals(set,chosen) {
    const merged = new Map();
    for (const id of set) {
      const n = nodes?.[id];
      if (!n) continue;
      const selected = n.choices?.find(c=>c.effect===Number(chosen[id]));
      const lines = n.choices ? [selected?.text] : n.displayStats||[];
      for (const text of lines) {
        if (!text) continue;
        const match = text.match(/(\d+(?:\.\d+)?)%/g);
        const additive = match?.length===1 && !/每有|每个|每当|总增|总降|上限为|至少|最多|达到|低于|高于/.test(text);
        const key = additive ? text.replace(match[0],'#%') : text;
        const entry = merged.get(key)||{text,count:0,total:0};
        entry.count++;
        if (additive) {
          entry.total+=parseFloat(match[0]);
          entry.text=key.replace('#%',num(entry.total)+'%');
        } else if (entry.count>1) entry.text=text+'（'+entry.count+' 个节点）';
        merged.set(key,entry);
      }
    }
    return [...merged.values()].map(v=>v.text);
  }
  function compareEffect(before,after,percent) {
    const values=after.match(/[+-]?\d+(?:\.\d+)?%?/g)||[];
    let index=0;
    return before.replace(/[+-]?\d+(?:\.\d+)?%?/g, original=>{
      const final=values[index++];
      return !final || final===original ? original : original+' ('+mult(percent)+') → '+final;
    });
  }
  function effects(a) {
    const m = a.map, pre = m.prefixes||[], suf = m.suffixes||[];
    const index = a.atlasTreeIndex ?? passives?.activeTree;
    const ids = passives?.trees?.[index], chosen = passives?.choices?.[index]||{};
    const set = new Set((ids||[]).map(Number));
    const fixed = m.fixedMagics||m.fixed_magics||{}, corrupt = m.corruptedMagics||m.corrupted_magics||{};
    const extras = [['固定',fixed],['腐化',corrupt],...(m.enchantments||[]).map(e=>['附魔',e.magics||{}])];
    const base = id => extras.reduce((n,[,mag])=>n+sum(mag[id]),0);
    const kinds = new Set((a.threads||[]).filter(t=>t.count>0).map(t=>t.currencyType)).size;
    // 按本图所用天赋套计算，不能用装置下一张图的选择。
    const small = [2929,3939,29605,31171,50686,50896,57123,58023].filter(id=>set.has(id)).length;
    const common = (m.rarity===4?0:small*2+6*set.has(25273)) + 5*kinds*set.has(30266)
      + 2*(pre.length+suf.length)*set.has(34393);
    const factor = 1+base(10170)/100;
    const boost = (side,choice) => base(3914)+base(side)+base(10168)*kinds+
      (common+(set.has(28477)&&Number(chosen[28477])===choice?25:0))*factor;
    const p = boost(3915,49076), s = boost(3916,17503);
    const estimate = !raw && Array.isArray(ids);
    toggle.textContent = raw?'看对比':'仅原值';
    toggle.hidden = body.hidden || !ids;
    line(ids ? '天赋 '+(Number(index)+1)+' · 前缀 '+mult(p)+' · 后缀 '+mult(s) : '未取得异界天赋，仅显示地图原值','note');
    if (base(10169)) line('随机核心天赋未返回明细，未计入估算。','note');
    const fields = [[5004,'怪物群规模'],[7645,'物品稀有度'],[7644,'异界掉落']];
    const summaryFields = [...fields,[7655,'稀有怪物数量'],[7656,'魔法怪物数量']];
    const totals = new Map(summaryFields.map(([id])=>[String(id),{base:0,end:0,rates:new Map()}]));
    const groups=[], seen=new Set();
    function add(label,mag,percent=0,explicit=false) {
      const rows = [], bonus = {};
      for (const [id,value] of Object.entries(mag||{})) {
        seen.add(id);
        const original = array(value);
        const vals = estimate && percent ? original.map(v=>Math.trunc(num(v*(100+percent)/100))) : original;
        const total=totals.get(id);
        if (total) {
          const start=sum(original), end=sum(vals);
          bonus[id]={start,end};
          total.base+=start;
          total.end+=end;
          if (start) total.rates.set(percent,(total.rates.get(percent)||0)+start);
        }
        if (!total || id==='7655' || id==='7656') {
          const [text,cls] = describe(id,vals);
          const before=describe(id,original)[0];
          rows.push([estimate && text!==before ? compareEffect(before,text,percent) : text,cls,label+' · '+before]);
        }
      }
      for (const [id,name] of fields) {
        if (!explicit && !bonus[id]) continue;
        const {start,end}=bonus[id]||{start:0,end:0};
        const change=estimate && explicit ? ' ('+mult(percent)+') → '+pct(end) : '';
        rows.push([name+' '+pct(start)+change,'contribution',label]);
      }
      if (rows.length) groups.push([[label,'source',label],...rows]);
    }
    for (const aff of pre) add('前缀 '+(aff.name||''),aff.magics,p,true);
    for (const aff of suf) add('后缀 '+(aff.name||''),aff.magics,s,true);
    for (const [label,mag] of extras) add(label,mag);
    add('地图',Object.fromEntries(Object.entries(m.magics||{}).filter(([id])=>!seen.has(id))));
    const q = Number(m.quality)||0;
    const more = {divination:'命运卡',threads:'丝线',avarice:'通货'}[m.qualityType];
    const extra = {};
    if (more && q) groups.push([[more+'掉落总增 '+q*2.5+'%','gain','品质']]);
    else if (m.qualityType==='procurement') extra[7645]=q*1.25;
    else extra[m.qualityType==='proliferation'?5004:7644]=q/2;
    const stats = [...set].flatMap(id=>nodes?.[id]?.displayStats||[]);
    const amount = pattern => stats.reduce((n,text)=>n+Number(text.match(pattern)?.[1]||0),0);
    const direct = {
      5004:stats.filter(t=>t==='你地图内的怪物群规模提高 1%').length,
      7645:stats.filter(t=>t==='地图内的物品稀有度提高 1%').length,
      7655:amount(/^你地图内的稀有怪物数量提高 (\d+)%$/),
      7656:amount(/^你地图内的魔法怪物数量提高 (\d+)%$/)
    };
    heading(estimate?'词缀合计 · 最终估算':'词缀合计 · 原值');
    for (const [id,name] of summaryFields) {
      const t=totals.get(String(id));
      const quality=extra[id]||0, tree=estimate?(direct[id]||0):0;
      if (!t.base && !quality && !tree) continue;
      const row=line('','total');
      const rates=[...t.rates].map(([rate,value])=>pct(value)+' ('+mult(rate)+')');
      const simple=estimate && rates.length===1 && !quality && !tree;
      line(name+(simple?' '+rates[0]+' →':''),'','span',row);
      line(pct(t.end+quality+tree),'','b',row);
      if (estimate && rates.length>1) line('原值 '+pct(t.base)+' · '+rates.join(' · '),'note');
      if (!simple && (estimate || quality)) {
        const mods = t.base ? '词缀 '+(estimate && rates.length===1 ? rates[0]+' → ' : '')+pct(t.end) : '';
        line([mods,quality?'品质 '+pct(quality):'',tree?'天赋 '+pct(tree):''].filter(Boolean).join(' · '),'note');
      }
    }
    if (estimate) line('按各词缀倍率逐条取整，再加品质与直接天赋。','note');
    gameplay(a);
    heading(`地图词缀 · ${pre.length} 前缀 / ${suf.length} 后缀`);
    if (!groups.length) line('无其他词缀','note');
    for (const rows of groups) {
      const group = line('','affix');
      for (const [text,cls,tip] of rows) line(text,cls,'div',group).title=tip;
    }
    if (ids && nodes) {
      const list = document.createElement('details');
      body.append(list);
      line('异界天赋合计与玩法条件','','summary',list);
      const combined = passiveTotals(set,chosen);
      const names = (a.threads||[]).map(t=>threadNames[t.currencyType-252]).filter(Boolean);
      if (a.kiracCraft?.appliedName) names.push(a.kiracCraft.appliedName);
      if (a.kiracCraft?.applied==='ambush') names.push('保险箱');
      const relevant = text => names.some(name=>text.includes(name));
      for (const text of combined.sort((x,y)=>relevant(y)-relevant(x))) {
        line(text,relevant(text)?'play':'note','div',list);
      }
    }
  }
  function render() {
    const a = data?.active, m = a?.map;
    const scroll = lastMap===m?.id ? body.scrollTop : 0;
    const expanded = lastMap===m?.id && body.querySelector("details")?.open;
    lastMap = m?.id;
    body.replaceChildren();
    title.textContent = m ? 'T'+m.tier+' '+(m.displayName||m.baseMap?.name||'当前地图') : '地图词缀';
    title.title = title.textContent;
    toggle.hidden = body.hidden || !m;
    if (data?.townPortal?.inHideout) line('已回城 · 以下为保留的地图','note');
    if (m) effects(a);
    else line(data?'当前没有活动异界地图':'正在读取地图…','note');
    if (expanded && body.querySelector("details")) body.querySelector("details").open=true;
    body.scrollTop = scroll;
  }
  async function loadFormats() {
    const urls = [...document.querySelectorAll('link[href],script[src]')].map(e=>e.href||e.src)
      .concat(performance.getEntriesByType('resource').map(e=>e.name));
    for (const url of new Set(urls)) {
      if (!url.startsWith(location.origin+'/assets/game-core~index~EquipmentModify~') ||
          !url.includes('BattleView') || !/\.js(?:\?|$)/.test(url)) continue;
      try {
        const mod = await import(url);
        const table = Object.values(mod).find(v=>typeof v?.[5004]==='function' && typeof v?.[7644]==='function');
        if (table) return table;
      } catch {}
    }
  }
  async function request(path,headers,signal) {
    const response = await fetch('/api/atlas/'+path,{headers,signal,cache:'no-store'});
    if (!response.ok) throw Error('HTTP '+response.status);
    const result = await response.json();
    if (!result.success || !result.data) throw Error('接口未返回数据');
    return result.data;
  }
  const onBattle = () => /^\/battle\/?$/.test(location.pathname);
  function watchId() {
    const path = location.pathname.match(/^\/watch\/battle(?:\/([^/]+))?\/?$/);
    return path ? (path[1] || new URLSearchParams(location.search).get('cid') || '').trim().toLowerCase() : '';
  }
  // 观战页的角色资料是进入页面时的快照，换图后以战斗画面为准。
  function watchInfo() {
    const page = panel.closest('.watch-page') || document;
    const text = (el,selector) => el?.querySelector(selector)?.textContent.trim() || '';
    const live = text(arena,'.arena-map');
    const snapshot = text(page,'.watch-map');
    const name = live && snapshot.split(/\s*·\s*/)[0]!==live ? live : snapshot || live;
    const events = new Set();
    for (const selector of ['.simulacrum-rewards','.trial-status-bar']) {
      const el = arena?.querySelector(selector);
      if (el) events.add(el.innerText.replace(/\s+/g,' ').trim());
    }
    for (const icon of arena?.querySelectorAll('.is-enemy .encounter-marks img, .is-enemy .essence-unit-marker') || []) {
      const label = icon.alt || icon.getAttribute('aria-label');
      if (label) events.add(label);
    }
    return {name,live,events:[...events],status:text(page,'.connection-status')};
  }
  function showWatch(info,force) {
    limited=true;
    refresh.hidden=toggle.hidden=true;
    const current=JSON.stringify(info);
    if (!force && current===stamp) return;
    stamp=current;
    title.title=title.textContent='观战 · '+(info.name||'等待地图');
    body.replaceChildren();
    if (!info.live && info.name) line('角色资料中的地图，等待实时画面。','note');
    if (info.status && info.status!=='实时观战') line(info.status,'note');
    if (info.events.length) {
      heading('当前遭遇');
      for (const event of info.events) line(event,'play');
    }
    line('观战画面未提供地图词缀和异界天赋明细。','note');
  }
  const identity = () => [localStorage.getItem('character_id')||'', (localStorage.getItem('token')||sessionStorage.getItem('token')||'').replace(/^Bearer\s+/i,'').trim()];
  let owner='', due=0, treeDue=0, pending, stamp='', limited=false;
  async function sync(force=false) {
    const mounted=mount();
    const watch=mounted && watchId();
    const [character,token] = mounted?identity():['',''];
    const self=watch && token && character.toLowerCase()===watch;
    const key = watch ? 'watch|'+watch+(self?'|'+token:'') : token?character+'|'+token:'';
    if (key!==owner) {
      pending?.abort();
      pending = data = passives = undefined;
      owner=key; due=treeDue=0; stamp='';
      limited=false;
      refresh.disabled=false;
      refresh.hidden=body.hidden;
      host.hidden=!key;
      fit();
      render();
    }
    if (watch && (!self || limited && Date.now()<due && !force)) {
      showWatch(watchInfo(),force);
      return;
    }
    if (!key || document.hidden || pending || (!force && Date.now()<due)) return;
    const controller = pending = new AbortController();
    const timeout = setTimeout(()=>controller.abort(),12000);
    const headers = {Authorization:'Bearer '+token};
    if (character) headers.CharacterId=character;
    refresh.disabled=true;
    try {
      const next = await request('session',headers,controller.signal);
      if (pending!==controller || (watch ? watchId()!==watch : !onBattle())) return;
      const a = next.active;
      if (watch && String(a?.map?.characterId||'').toLowerCase()!==watch) {
        data=passives=undefined;
        due=Date.now()+15000;
        showWatch(watchInfo(),true);
        return;
      }
      if (a?.map && (force || a.map.id!==data?.active?.map?.id || Date.now()>=treeDue || !formats)) {
        const [tree,fmt,dict] = await Promise.all([
          request('passives',headers,controller.signal).catch(()=>null),
          formats || loadFormats(),
          nodes || fetch('/assets/atlasTree.client-CyimCmLo.json',{signal:controller.signal}).then(r=>r.json()).then(j=>j.nodes).catch(()=>null)
        ]);
        if (pending!==controller) return;
        passives=tree; formats=fmt; nodes=dict;
        treeDue=Date.now()+(tree?60000:15000);
      }
      if ((watch ? watchId()!==watch : !onBattle()) || identity().join('|')!==character+'|'+token) return;
      limited=false;
      refresh.hidden=body.hidden;
      data=next;
      const current = JSON.stringify([{...a,remainingSecs:undefined},next.townPortal,passives?.revision,!!formats,!!nodes]);
      if (force || stamp!==current) render();
      stamp=current;
      due=Date.now()+Math.min(15000,Math.max(2000,(a?.remainingSecs??15)*1000));
    } catch (e) {
      if (pending!==controller || (watch ? watchId()!==watch : !onBattle())) return;
      if (watch) {
        data=passives=undefined;
        due=Date.now()+30000;
        showWatch(watchInfo(),true);
        return;
      }
      data=undefined; stamp=''; render();
      body.textContent='地图读取失败，稍后重试 · '+e.message;
      due=Date.now()+30000;
    } finally {
      clearTimeout(timeout);
      if (pending===controller) { pending=undefined; refresh.disabled=false; }
    }
  }
  refresh.onclick=()=>sync(true);
  document.addEventListener('visibilitychange',()=>sync(!document.hidden));
  setInterval(()=>sync(),1000);
  sync();
})();
} catch (error) {
  console.error('[玩法整合包] FPOE 战斗地图词缀 初始化失败', error);
}

function showPackWelcome() {
  const key = 'fpoe-pack:welcome-hidden';
  const revision = 'c2c52b59eca44f283042';
  try {
    if (localStorage.getItem(key) === revision) return;
  } catch { /* 禁用本地存储时仍可关闭本次提示。 */ }

  const testServer = location.hostname === 'poe-test.faith.wang';
  const features = testServer ? [['战斗', '战斗地图词缀查看']] : [
    ['夺宝奇兵', '自动筛选并连跑契约和蓝图，按优先级领取展柜奖励，统计收益'],
    ['帝王迷宫', '连续跑迷宫，自定义泉水工艺顺序'],
    ['禁忌圣所', '先续开再清理遗物，统计收益。单条、双条可分别设置词缀和形状，支持同时命中'],
    ['驱灵仪式', '筛选、购买、延后或重置奖励'],
    ['先祖秘藏', '图金、丹宁自动刷新与购买，分别统计收益'],
    ['裂隙', '连续培育赠礼，记住五换一的来源和目标'],
    ['通货', '一键兑换永战之域并入队，队满时地图留在背包'],
    ['命运卡', '连续兑换，未知的命运卡可全部开启'],
    ['先驱纹章', '预览戒指库存与组合，批量兑换纹章'],
    ['商店', '主动技能标签，按名称、标签或需求武器搜索'],
    ['涂油效果', '查看天赋效果和圣油配方'],
    ['战斗与观战', '查看战斗地图词缀']
  ];
  const dialog = document.createElement('dialog');
  dialog.id = 'fpoe-pack-welcome';
  dialog.className = 'fp-panel';
  dialog.setAttribute('aria-labelledby', 'fp-welcome-title');
  dialog.innerHTML = `
    <h2 id="fp-welcome-title">欢迎使用玩法整合包</h2>
    <p>${testServer ? '测试服' : '正式服'}目前支持 ${features.length} 项功能${testServer ? '' : '，可从后台小窗免刷新返回玩法'}</p>
    <dl>${features.map(([name,description]) => `<dt>${name}</dt><dd>${description}</dd>`).join('')}</dl>
    <div class="fp-welcome-actions">
      <span>整合包更新后会再次提示</span>
      <button type="button" class="ant-btn ant-btn-primary" autofocus>OK</button>
    </div>`;
  dialog.querySelector('button').onclick = () => {
    try {
      localStorage.setItem(key, revision);
    } catch { /* 禁用存储时仍可关闭本次提示。 */ }
    dialog.close();
  };
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  document.body.append(dialog);
  dialog.showModal();
}

try {
  showPackWelcome();
} catch (error) {
  console.error('[玩法整合包] 欢迎提示初始化失败', error);
}

if (location.hostname === 'poe-test.faith.wang') return;

// 只管理整合包发起的操作。读取库存、查询状态和查看面板不占用运行名额。
const packTasks = (() => {
  const names = {
    heist: '夺宝', labyrinth: '迷宫', sanctum: '圣所', ritual: '驱灵',
    rings: '先驱纹章', cards: '命运卡', tujen: '图金', dannig: '丹宁', breach: '培育', legion: '永战之域开图'
  };
  const character = () => localStorage.getItem('character_id') || sessionStorage.getItem('character_id');
  let current = null;
  let noticeTimer;
  const dock = document.createElement('aside');
  dock.id = 'fpoe-pack-progress';
  dock.setAttribute('aria-label', '玩法进度');
  dock.innerHTML = `<div class="fp-heading"><strong></strong>
    <button type="button" class="fp-stop ant-btn ant-btn-sm ant-btn-default ant-btn-dangerous"></button></div>
    <div class="fp-message" role="status"></div>
    <button type="button" class="fp-return ant-btn ant-btn-sm ant-btn-default"></button>`;
  const title = dock.querySelector('strong');
  const stop = dock.querySelector('.fp-stop');
  const back = dock.querySelector('.fp-return');
  const route = () => location.pathname + location.search + location.hash;
  const details = dock.querySelector('.fp-message');
  const notice = document.createElement('div');
  notice.id = 'fpoe-pack-busy';
  notice.setAttribute('role','alert');
  function warn(message) {
    notice.textContent = message;
    document.body.append(notice);
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => notice.remove(), 3500);
  }
  function setText(el,text) {
    if (el.textContent !== text) el.textContent = text;
  }
  function draw() {
    if (!current?.started || current.anchor?.isConnected) {
      dock.remove();
      return;
    }
    if (!dock.isConnected) document.body.append(dock);
    setText(title, typeof current.title === 'function' ? current.title() : current.title);
    stop.disabled = !!current.stopping;
    setText(stop, current.stopping ? '停止中…' : '停止' + names[current.key]);
    back.hidden = current.route === route();
    back.disabled = !!current.returning;
    setText(back, '返回' + names[current.key]);
    const progress = current.nodes.filter(el => !el.hidden).map(el => el.textContent.trim()).filter(Boolean);
    setText(details, progress.join('\n') || '正在准备…');
  }
  stop.onclick = () => {
    if (!current?.started || current.stopping) return;
    current.stopping = true;
    current.cancel();
    draw();
  };
  back.onclick = async () => {
    const task = current;
    if (!task?.started || task.returning || task.route === route()) return;
    const router = document.getElementById('app')?.__vue_app__?.config?.globalProperties?.$router;
    if (!router?.push) return warn('未找到游戏路由，请从游戏菜单返回。');
    task.returning = true;
    draw();
    try {
      await router.push(task.route);
      if (current === task && route() !== task.route) warn('未能返回' + names[task.key] + '，请从游戏菜单进入。');
    } catch {
      if (current === task) warn('未能返回' + names[task.key] + '，请从游戏菜单进入。');
    } finally {
      task.returning = false;
      draw();
    }
  };
  const observer = new MutationObserver(draw);
  async function run(key, config, work) {
    if (current) {
      warn('请先停止' + names[current.key] + '，等待当前操作结束后再启动。');
      return;
    }
    const task = current = {key, route:route(), ...config, character:character(), url:location.href};
    const execute = async lock => {
      if (!lock) return warn('另一标签页正在运行玩法，请先停止该任务。');
      if (character() !== task.character || task.url !== location.href) return;
      try {
        task.started = true;
        details.scrollTop = 0;
        observer.observe(document.body, {childList:true,subtree:true});
        for (const el of task.nodes) observer.observe(el, {childList:true,subtree:true,characterData:true});
        const result = work();
        try { draw(); } finally { await result; }
      } finally {
        observer.disconnect();
        task.started = false;
        dock.remove();
      }
    };
    try {
      // 不排队。等待原操作所有已发请求返回后才释放，包括手动停止和异常退出。
      if (navigator.locks) await navigator.locks.request('fpoe-pack-activity', {ifAvailable:true}, execute);
      else await execute(true);
    } catch (error) {
      warn(names[key] + '未能继续，请检查游戏状态。' + error.message);
    } finally {
      current = null;
    }
  }
  return {run};
})();

function packPanel(panel, title, stopButton) {
  panel.classList.add('fp-panel', 'league-panel');
  const bar = document.createElement('div');
  bar.className = 'fp-heading league-panel-head';
  const heading = document.createElement('h2');
  heading.textContent = title;
  bar.append(heading);
  if (stopButton) {
    stopButton.classList.add('fp-stop', 'ant-btn-dangerous');
    bar.append(stopButton);
  }
  panel.prepend(bar);
  // 让原版组件样式接管按钮和输入框。迷宫、圣所已有的组件类保持不变。
  for (const button of panel.querySelectorAll('button:not(.ant-btn)')) {
    const primary = button.matches('[data-start],[data-blueprint],[data-equip],.precursor-start');
    button.classList.add('ant-btn', 'ant-btn-sm', primary ? 'ant-btn-primary' : 'ant-btn-default');
  }
  for (const field of panel.querySelectorAll('select,input[type=search],input[type=number]')) {
    field.classList.add('ant-input', 'ant-input-sm');
  }
}

// 先祖秘藏、裂隙和永恒印记共享请求。写入是否重试由各自的库存核对逻辑决定。
function packRequests(check, progress) {
  class Limited extends Error {
    constructor(header) {
      super('请求限流（429）');
      this.ms = Number.isFinite(Number(header)) ? Number(header) * 1000 : Date.parse(header) - Date.now();
    }
  }

  async function request(job, path, body) {
    check(job);
    const headers = {Authorization: 'Bearer ' + job.auth, CharacterId: job.id};
    if (body) headers['Content-Type'] = 'application/json';
    const response = await fetch('/api/' + path, {
      headers, method: body ? 'POST' : 'GET', body: body && JSON.stringify(body),
      cache: 'no-store', signal: AbortSignal.timeout(20000)
    });
    if (response.status === 429) throw new Limited(response.headers.get('Retry-After'));
    const result = await response.json().catch(() => null);
    if (!response.ok || result?.success !== true) throw Error(result?.message || '请求异常，请核对库存');
    return result.data;
  }

  async function cooldown(job, error, retry) {
    if (retry >= 5) throw Error('连续限流（429），请稍后再试');
    const deadline = Date.now() + (error.ms > 0 ? error.ms : 3000 * 2 ** retry);
    while (Date.now() < deadline) {
      check(job);
      const left = deadline - Date.now();
      progress(job, `429 限流，${Math.ceil(left / 1000)} 秒后继续`);
      await new Promise(resolve => {
        const timer = setTimeout(resolve, Math.min(1000, left));
        job.wait = () => { clearTimeout(timer); resolve(); };
      });
      job.wait = null;
    }
  }

  return { request, Limited, cooldown };
}

try {
// 图金、丹宁的商店各自保存筛选。只在用户点击开始后读取余额和货架。
(() => {
  'use strict';
  const merchants = {
    tujen: { name: '图金', artifact: '卓越黑镰神器', token: '异域铸币', targets: {
      1:'工匠石', 2:'幻色石', 3:'链结石', 4:'蜕变石', 5:'机会石', 6:'点金石', 7:'增幅石', 8:'改造石',
      9:'崇高石', 10:'混沌石', 11:'富豪石', 12:'重铸石', 13:'神圣石', 14:'瓦尔宝珠', 15:'卡兰德的魔镜',
      16:'磨刀石', 17:'护甲片', 18:'剥离石', 19:'破溃宝珠', 34:'玻璃弹珠', 35:'灌顶石', 36:'启明石',
      37:'祝福石', 38:'宝石匠的棱镜', 39:'辛格拉的发辫', 40:'倒映薄雾', 44:'知识卷轴', 63:'裁剪石',
      194:'未知的命运卡', 195:'卡兰德的魔镜碎片', 262:'崇神石'
    }},
    dannig: { name: '丹宁', artifact: '卓越烈日神器', token: '葬礼徽章', targets: {
      322:'卓越裂环神器', 323:'卓越黑镰神器', 324:'卓越教团神器', 326:'骨牌', 327:'异域铸币', 328:'废金属',
      logbook:'先祖秘藏日志'
    }}
  };
  const character = () => localStorage.getItem('character_id') || sessionStorage.getItem('character_id');
  const token = () => (localStorage.getItem('token') || sessionStorage.getItem('token') || '').replace(/^Bearer\s+/i, '');
  const integer = n => Number.isSafeInteger(n) && n >= 0;
  const positive = n => integer(n) && n > 0;
  const sameRole = job => job.id === character() && job.auth === token();
  const views = new Map();
  let current;

  const emptyStats = () => ({bought:0, spent:0, refreshes:0, items:Object.create(null)});
  function readStats(key) {
    const stats = emptyStats();
    try {
      const saved = JSON.parse(localStorage.getItem(key));
      for (const field of ['bought','spent','refreshes']) {
        if (integer(saved?.[field])) stats[field] = saved[field];
      }
      for (const [name,item] of Object.entries(saved?.items || {})) {
        if (positive(item?.amount) && positive(item.spent) && positive(item.bought)) stats.items[name] = item;
      }
    } catch { /* 尚无可用的统计记录。 */ }
    return stats;
  }

  function renderStats(ui) {
    if (!ui.statsPanel.open) return;
    const stats = ui.scope.value === 'run' ? ui.run : ui.total;
    const num = value => value.toLocaleString('zh-CN');
    ui.overview.textContent = stats
      ? `已购 ${num(stats.bought)} 笔 · 消耗${ui.info.artifact} ×${num(stats.spent)} · ${ui.info.token} ×${num(stats.refreshes)}`
      : '暂无本轮记录';
    if (ui.saveFailed) ui.overview.textContent += ' · 浏览器未能保存累计收益';
    const rows = document.createDocumentFragment();
    for (const [name,item] of Object.entries(stats?.items || {}).sort((a,b)=>b[1].spent-a[1].spent)) {
      const row = document.createElement('tr');
      for (const value of [name,num(item.amount),num(item.bought),num(item.spent)]) {
        const cell = document.createElement('td');
        cell.textContent = value;
        row.append(cell);
      }
      rows.append(row);
    }
    ui.items.replaceChildren(rows);
    ui.items.closest('table').hidden = !ui.items.childElementCount;
  }

  function recordTrade(ui, entry) {
    for (const stats of [ui.run,ui.total]) {
      if (entry.refresh) {
        stats.refreshes++;
        continue;
      }
      stats.bought++;
      stats.spent += entry.price;
      const item = stats.items[entry.name] ??= {amount:0,bought:0,spent:0};
      item.amount += entry.amount;
      item.bought++;
      item.spent += entry.price;
    }
    try {
      localStorage.setItem(ui.statsKey, JSON.stringify(ui.total));
      ui.saveFailed = false;
    } catch { ui.saveFailed = true; }
    renderStats(ui);
  }

  function check(job) {
    if (job.stop) throw Error('已停止');
    if (!sameRole(job)) throw Error('角色或登录状态已变更');
  }

  function progress(job, text) {
    const {bought, refreshes, spent} = job.ui.run;
    job.ui.output.textContent = `${text} · 已购 ${bought} 笔 · 刷新 ${refreshes}/${job.limit} · 花费 ${spent} 神器`;
  }

  function stop(job) {
    if (job.stop) return;
    job.stop = true;
    job.ui.stop.disabled = true;
    job.wait?.();
    progress(job, '正在停止');
  }

  const { request, Limited, cooldown } = packRequests(check, progress);

  // 日志的 index 与普通兑换分别从 0 开始。任何未知列表均不触发付费刷新。
  async function readShop(job) {
    const [state, wallet] = await Promise.allSettled([
      request(job, 'expedition'), request(job, 'character/currency')
    ]);
    check(job);
    for (const result of [state, wallet]) if (result.status === 'rejected') throw result.reason;
    const data = state.value;
    const faction = data?.catalog?.factions?.find(f => f.npc === job.npc);
    const stacks = wallet.value?.expeditionStacks;
    const balance = currency => {
      if (!stacks || !positive(currency?.currencyType)) throw Error('无法确认商店货币');
      const value = stacks[currency.currencyType] ?? 0;
      if (!integer(value)) throw Error('商店余额异常');
      return value;
    };
    const artifacts = balance(faction?.artifact), tokens = balance(faction?.reroll);
    const options = [];
    let count = 0;
    function add(group, logbook) {
      if (!Array.isArray(group?.offers) || !Array.isArray(group.sold)) throw Error('商店商品状态不完整');
      count += group.offers.length;
      group.offers.forEach((item, index) => {
        if (group.sold.includes(index)) return;
        if (!positive(item?.price) || (logbook ? !positive(item.itemLevel) : !positive(item.currencyType) || !positive(item.amount))) {
          throw Error('商品价格或数量异常');
        }
        const key = logbook ? 'logbook' : String(item.currencyType);
        if (!job.selected.has(key) && !(job.all && !logbook)) return;
        if (logbook && item.itemLevel < job.level) return;
        if (job.maxPrice && item.price > job.maxPrice) return;
        const name = logbook ? '先祖秘藏日志 Lv.' + item.itemLevel : job.ui.info.targets[key] || '通货 #' + key;
        options.push({
          index, logbook, price: item.price, name, amount:logbook ? 1 : item.amount,
          label: logbook ? name : name + ' ×' + item.amount
        });
      });
    }
    add(data[job.npc], false);
    if (job.npc === 'dannig') add(data.dannigLogbooks, true);
    if (!count) throw Error('暂无商品，请先解锁商店');
    return {artifacts, tokens, options, data};
  }

  async function cycle(job) {
    let retry = 0;
    let pending;
    while (true) {
      try {
        // 停止时只核对已提交的那一笔。仍检查角色与登录状态，绝不再发起写入。
        const shop = await readShop(pending ? {...job,stop:false} : job);
        // 已成功的写入只核对结果。即使读取时发生 429，也不能重复购买或刷新。
        if (pending) {
          if (pending.refresh) {
            if (shop.tokens !== pending.tokens - 1) throw Error('刷新消耗未能确认，请核对库存');
          } else {
            const group = pending.logbook ? shop.data.dannigLogbooks : shop.data[job.npc];
            if (!group.sold.includes(pending.index)) throw Error('未能确认商品已售出，请核对库存');
          }
          recordTrade(job.ui, pending);
          pending = null;
          retry = 0;
        }
        check(job);
        const budget = shop.artifacts - job.reserve;
        const offer = shop.options.find(item => item.price <= budget);
        if (offer) {
          progress(job, '正在购买 ' + offer.label);
          const path = offer.logbook ? 'expedition/dannig/logbook' : 'expedition/buy';
          const body = offer.logbook ? {index:offer.index} : {npc:job.npc,index:offer.index};
          job.touched = true;
          await request(job, path, body);
          pending = offer;
        } else {
          if (shop.options.length) return '神器不足或达到保留下限，已保留当前商品';
          if (job.ui.run.refreshes >= job.limit) return job.limit ? '已达到刷新上限' : '本页购买完成';
          if (budget <= 0) return '已达到神器保留下限';
          if (!shop.tokens) return job.ui.info.token + '不足';
          progress(job, '正在刷新' + job.ui.info.name + '商店');
          job.touched = true;
          await request(job, 'expedition/refresh', {npc:job.npc});
          pending = {refresh:true, tokens:shop.tokens};
        }
        retry = 0;
      } catch (error) {
        check(job);
        if (!(error instanceof Limited)) throw error;
        // 被限流的写入没有成交。等待后重新按最新货架选择，不能照抄上次的行号。
        await cooldown(job, error, retry++);
      }
    }
  }

  function launch(ui) {
    const job = { ui, npc:ui.npc, id:character(), auth:token(), ...ui.read() };
    if (!job.id || !job.auth) return ui.message('请先登录并选择角色');
    const page = ui.root.closest('.expedition-page');
    if (page?.getAttribute('aria-busy') === 'true' || page?.querySelector(':scope > header button:disabled')) {
      return ui.message('原版面板正在更新，请稍后再试');
    }
    if (!job.all && !job.selected.size) {
      ui.showOptions(true);
      return ui.message('请先勾选要购买的商品');
    }
    if (![job.limit, job.reserve, job.maxPrice, job.level].every(integer)) {
      ui.showOptions(true);
      return ui.message('请将次数、价格和下限填为非负整数');
    }
    ui.save();
    return packTasks.run(job.npc, {
      title: ui.info.name + '自动购买', nodes:[ui.output], anchor:ui.root, cancel:()=>stop(job)
    }, async () => {
      if (!ui.root.isConnected || !sameRole(job)) return;
      current = job;
      ui.run = emptyStats();
      if (!ui.saveFailed) ui.total = readStats(ui.statsKey);
      ui.scope.value = 'run';
      renderStats(ui);
      ui.showOptions(false);
      syncBusy();
      progress(job, '正在读取商品');
      try {
        const reason = await cycle(job);
        progress(job, reason);
      } catch (error) {
        progress(job, job.stop ? '已停止' : error.message);
      } finally {
        current = null;
        syncBusy();
        if (job.touched && sameRole(job)) {
          // 顶部刷新只重读原版面板，不点商人的付费刷新按钮。
          document.querySelector('.expedition-page > header button')?.click();
        }
      }
    });
  }

  function syncBusy() {
    for (const ui of views.values()) {
      const running = current?.ui === ui;
      ui.start.hidden = running;
      ui.stop.hidden = !running;
      ui.stop.disabled = !running || !!current?.stop;
      ui.start.disabled = ui.fields.disabled = ui.limit.disabled = !!current;
      ui.root.closest('.expedition-merchant')?.toggleAttribute('data-fp-trading', !!current);
    }
  }

  function createView(npc, info, id) {
    const root = document.createElement('div');
    root.className = 'fp-panel fp-merchant';
    root.dataset.npc = npc;
    root.setAttribute('aria-label', info.name + '自动购买');
    root.innerHTML = `<div class="fp-trade-bar">
      <button type="button" class="ant-btn ant-btn-sm ant-btn-default" data-options aria-expanded="false"></button>
      <label>最多刷新 <input class="ant-input ant-input-sm" data-limit type="number" min="0" value="1"> 次</label>
      <button type="button" class="ant-btn ant-btn-sm ant-btn-primary" data-buy>自动购买</button>
      <button type="button" class="ant-btn ant-btn-sm ant-btn-default ant-btn-dangerous" data-halt hidden>停止</button>
    </div>
    <div data-options-panel hidden>
      <fieldset>
        <div class="fp-trade-limits">
          <label>保留神器 <input type="number" class="ant-input ant-input-sm" data-reserve min="0" value="0"></label>
          <label>每笔限价 <input type="number" class="ant-input ant-input-sm" data-price min="0" value="0"></label>
          ${npc === 'dannig' ? '<label>日志最低等级 <input type="number" class="ant-input ant-input-sm" data-level min="0" value="0"></label>' : ''}
        </div>
        <div class="fp-trade-head">
          <label><input type="checkbox" data-all> ${npc === 'tujen' ? '全部通货' : '全部限量兑换'}</label>
          <button type="button" class="ant-btn ant-btn-sm ant-btn-default" data-clear>清空选择</button>
        </div>
        <div class="fp-trade-list"></div>
        <p class="league-muted">先买当前页，再用${info.token}刷新。刷新 0 次只买本页，限价 0 表示不限。${npc === 'dannig' ? '日志单独勾选，保留原版 1:1 兑换。' : ''}</p>
      </fieldset>
    </div><output role="status"></output>
    <details data-trade-stats>
      <summary>收益统计</summary>
      <label>统计范围 <select aria-label="${info.name}收益范围" class="ant-input ant-input-sm">
        <option value="run">本轮</option><option value="total" selected>累计</option>
      </select></label>
      <p class="league-muted" data-trade-overview></p>
      <div class="fp-trade-table">
        <table hidden><thead><tr><th>获得物品</th><th>数量</th><th>笔数</th><th>神器支出</th></tr></thead><tbody></tbody></table>
      </div>
    </details>`;
    const find = s => root.querySelector(s);
    const key = 'fpoe-pack:expedition:' + id + ':' + npc;
    const statsKey = key + ':earnings';
    const options = find('[data-options]'), details = find('[data-options-panel]');
    const fields = find('fieldset'), all = find('[data-all]'), list = find('.fp-trade-list');
    const inputs = {limit:find('[data-limit]'),reserve:find('[data-reserve]'),maxPrice:find('[data-price]'),level:find('[data-level]')};
    let saved;
    try { saved = JSON.parse(localStorage.getItem(key)); } catch { /* 使用默认值 */ }
    for (const [k,input] of Object.entries(inputs)) if (input && integer(saved?.[k])) input.value = saved[k];
    all.checked = saved?.all === true;
    const targets = Object.entries(info.targets).map(([value,name])=>{
      const label = document.createElement('label');
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.value = value;
      input.checked = Array.isArray(saved?.selected) && saved.selected.includes(value);
      label.append(input, name);
      list.append(label);
      return input;
    });
    const ui = {
      statsKey, total:readStats(statsKey), statsPanel:find('[data-trade-stats]'), scope:find('select'),
      overview:find('[data-trade-overview]'), items:find('tbody'),
      root, info, npc, fields, limit:inputs.limit, output:find('output'), start:find('[data-buy]'), stop:find('[data-halt]'),
      message(text) { ui.output.textContent = text; },
      read() {
        const values = Object.fromEntries(Object.entries(inputs).map(([k,input])=>[k,input?.valueAsNumber ?? 0]));
        return {...values, all:all.checked, selected:new Set(targets.filter(el=>el.checked).map(el=>el.value))};
      },
      save() {
        const config = ui.read();
        try { localStorage.setItem(key,JSON.stringify({...config,selected:[...config.selected]})); }
        catch { ui.message('无法保存商人设置'); }
      },
      showOptions(open) {
        details.hidden = !open;
        options.setAttribute('aria-expanded', String(open));
      }
    };
    function update() {
      const {selected} = ui.read();
      for (const input of targets) input.disabled = all.checked && input.value !== 'logbook';
      const hint = all.checked ? (npc === 'dannig' && !selected.has('logbook') ? '全兑换' : '全部') : selected.size + ' 种';
      options.textContent = '选购 · ' + hint;
      options.title = all.checked ? hint : [...selected].map(k=>info.targets[k]).join('、');
    }
    options.onclick = () => ui.showOptions(details.hidden);
    function changed() {
      if (!current) ui.message('');
      update();
      ui.save();
    }
    ui.statsPanel.ontoggle = ui.scope.onchange = () => renderStats(ui);
    root.addEventListener('change', event => { if (event.target !== ui.scope) changed(); });
    find('[data-clear]').onclick = () => {
      all.checked = false;
      targets.forEach(input=>input.checked = false);
      changed();
    };
    ui.start.onclick = () => launch(ui);
    ui.stop.onclick = () => { if (current?.ui === ui) stop(current); };
    update();
    return ui;
  }

  let role;
  function mount() {
    const id = character();
    if (current && !sameRole(current)) stop(current);
    if (id !== role) {
      for (const ui of views.values()) ui.root.remove();
      views.clear();
      role = id;
    }
    if (!id || !document.querySelector('.expedition-page')) return;
    for (const [npc, info] of Object.entries(merchants)) {
      const head = document.querySelector(`.expedition-page .expedition-merchant[aria-label="${info.name}"] > .league-panel-head`);
      if (!head) continue;
      if (!views.has(npc)) views.set(npc,createView(npc,info,id));
      const ui = views.get(npc);
      if (head.nextElementSibling !== ui.root) {
        head.after(ui.root);
        syncBusy();
      }
    }
  }

  document.addEventListener('click', event=>{
    if (!current || !(event.target instanceof Element) || event.target.closest('.fp-merchant')) return;
    if (event.target.closest('.expedition-merchant[data-fp-trading] button')) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  },true);
  let queued = false;
  new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(()=>{ queued = false; mount(); });
  }).observe(document.body,{childList:true,subtree:true});
  window.addEventListener('storage', event=>{
    mount();
    for (const ui of views.values()) {
      if (current?.ui !== ui && event.key === ui.statsKey) {
        ui.total = readStats(ui.statsKey);
        renderStats(ui);
      }
    }
  });
  window.addEventListener('pagehide', ()=>{ if (current) stop(current); });
  mount();
})();
} catch (error) {
  console.error('[玩法整合包] expedition.js 初始化失败', error);
}

try {
// 使用原版下拉框的值和更新事件，按角色保存类型，不保存会变化的持有量文字。
(() => {
  'use strict';
  const character = () => localStorage.getItem('character_id') || sessionStorage.getItem('character_id');
  const token = () => (localStorage.getItem('token') || sessionStorage.getItem('token') || '').replace(/^Bearer\s+/i,'');
  const sameRole = job => character() === job.id && token() === job.auth;
  const valid = n => Number.isSafeInteger(n) && n >= 0;
  let current, owner, memory, lastId;
  const strip = document.createElement('div');
  strip.className = 'fp-breach-progress fp-settings';
  strip.innerHTML = '<output role="status"></output><button type="button" class="ant-btn ant-btn-sm ant-btn-default ant-btn-dangerous">停止</button>';
  const output = strip.querySelector('output');
  const halt = strip.querySelector('button');
  halt.onclick = () => { if (current) stop(current); };

  function findPageOwner(page) {
    if (owner?.subTree?.el === page && !owner.isUnmounted) return owner;
    const seen = new Set();
    function visit(node) {
      if (!node || typeof node !== 'object' || seen.has(node)) return;
      seen.add(node);
      const child = node.component;
      if (child?.subTree?.el === page && child.type?.__name === 'Breach') return child;
      if (child) return visit(child.subTree);
      if (node.suspense) return visit(node.suspense.activeBranch);
      if (Array.isArray(node.children)) for (const item of node.children) {
        const hit = visit(item);
        if (hit) return hit;
      }
    }
    for (const root of document.querySelectorAll('#app,[data-v-app]')) {
      owner = visit(root._vnode);
      if (owner) return owner;
    }
  }

  function rememberExchange(page, id) {
    const bar = page.querySelector('.breach-exchange-bar');
    if (!bar) { memory = null; return; }
    const component = findPageOwner(page);
    // 原版在裂隙页直接渲染两个 ASelect，仅访问五换一栏内的控件。
    function findBar(vnode) {
      if (vnode?.el === bar) return vnode;
      if (Array.isArray(vnode?.children)) for (const item of vnode.children) {
        const found = findBar(item);
        if (found) return found;
      }
    }
    const node = findBar(component?.subTree);
    if (!Array.isArray(node?.children)) return;
    const controls = node.children.map(child => child?.props).filter(props =>
      Array.isArray(props?.options) && typeof props['onUpdate:value'] === 'function');
    if (controls?.length !== 2 || controls.some(p=>p.disabled)) return;
    const key = 'fpoe-pack:breach:exchange:' + id;
    const fresh = memory?.bar !== bar || memory.key !== key;
    if (fresh) {
      let saved;
      try { saved = JSON.parse(localStorage.getItem(key)); } catch { /* 首次进入 */ }
      memory = {bar, key, saved:{sourceKind:saved?.sourceKind, targetKind:saved?.targetKind}};
    }
    let changed = false;
    for (const [index,field] of ['sourceKind','targetKind'].entries()) {
      const control = controls[index];
      const available = value => control.options.some(o=>o.value === value);
      const value = control.value;
      const saved = memory.saved[field];
      if (fresh) {
        // 角色切换后原版组件可能被复用，不能沿用上一角色的值。
        const restored = available(saved) ? saved : undefined;
        if (value !== restored) control['onUpdate:value'](restored);
      } else if (value !== undefined && !available(value)) {
        // 同类型赠礼不足五枚时保留记忆，清掉原版可能残留的失效选择。
        control['onUpdate:value'](undefined);
      } else if (value === undefined && available(saved)) {
        control['onUpdate:value'](saved);
      } else if (value !== undefined && saved !== value) {
        memory.saved[field] = value;
        changed = true;
      }
    }
    if (changed) {
      try { localStorage.setItem(key, JSON.stringify(memory.saved)); } catch { /* 本次页面继续使用 */ }
    }
  }

  function check(job) {
    if (job.stop) throw Error('已停止');
    if (!sameRole(job)) throw Error('角色或登录状态已变更');
  }
  function progress(job, text) {
    if (job.id !== character()) return;
    output.textContent = `${job.name} Lv.${job.level} · ${job.done}/${job.total} · ${text}`;
  }
  function stop(job) {
    if (job.stop) return;
    job.stop = true;
    halt.disabled = true;
    job.wait?.();
    progress(job, '正在停止');
  }
  const {request, Limited, cooldown} = packRequests(check, progress);

  async function cultivate(job) {
    let retry = 0;
    let previous;
    while (true) {
      check(job);
      try {
        const view = await request(job, 'breach');
        check(job);
        if (!Array.isArray(view?.wombgifts) || !valid(view.hiveblood)) throw Error('赠礼库存异常');
        const rows = view.wombgifts.filter(g => g.itemLevel === job.level && g.name === job.name);
        const gift = rows[0];
        if (rows.length > 1 || (gift && (!gift.kind || !valid(gift.count) || !valid(gift.cost) ||
            (job.kind && gift.kind !== job.kind)))) throw Error('赠礼信息已变化，请核对库存');
        if (previous !== undefined && (gift?.count ?? 0) >= previous) throw Error('未确认赠礼消耗，请核对库存');
        if (!gift?.count || job.done >= job.total) return '培育完成';
        if (view.hiveblood < gift.cost) return `虫巢之血还差 ${gift.cost - view.hiveblood}`;
        if (!gift.canBirth) return '当前无法继续培育';
        job.kind = gift.kind;
        job.total = Math.min(job.total, job.done + gift.count);
        progress(job, `培育中 · 还剩 ${view.hiveblood} 虫巢之血`);
        job.touched = true;
        await request(job, 'breach/birth', {kind:job.kind, itemLevel:job.level});
        previous = gift.count;
        job.done++;
        retry = 0;
        if (job.done === job.total) return '培育完成';
      } catch (error) {
        check(job);
        if (!(error instanceof Limited)) throw error;
        await cooldown(job, error, retry++);
      }
    }
  }

  function start(row) {
    const page = row.closest('.breach-page');
    if (!page || page.getAttribute('aria-busy') === 'true' || page.querySelector(':scope > header button:disabled')) return;
    const number = selector => Number(row.querySelector(selector)?.textContent.match(/\d+/)?.[0]);
    const job = {
      id:character(), auth:token(), done:0, total:number('.breach-count'),
      level:number('.breach-level-cell'), name:row.querySelector('.breach-name')?.textContent.trim()
    };
    if (!job.id || !job.auth || !job.name || !valid(job.level) || !valid(job.total) || job.total < 1) return;
    return packTasks.run('breach', {
      title:'裂隙连续培育', nodes:[output], anchor:strip, cancel:()=>stop(job)
    }, async () => {
      if (!row.isConnected || !sameRole(job)) return;
      current = job;
      progress(job, '正在核对库存');
      mount();
      try {
        const reason = await cultivate(job);
        progress(job, reason);
      } catch (error) {
        progress(job, job.stop ? '已停止' : error.message);
      } finally {
        current = null;
        mount();
        if (job.touched && sameRole(job)) document.querySelector('.breach-page > header button')?.click();
      }
    });
  }

  function mount() {
    const id = character();
    if (current && !sameRole(current)) stop(current);
    if (lastId !== id) {
      lastId = id;
      memory = null;
      strip.remove();
      output.textContent = '';
    }
    const page = document.querySelector('.breach-page');
    if (!page || !id) { owner = memory = null; return; }
    const tree = page.querySelector('section[aria-label="起源之树"]');
    if (!tree) return;
    if (output.textContent && (!current || sameRole(current)) && strip.parentElement !== tree) {
      const list = tree.querySelector('.breach-list');
      tree.insertBefore(strip, list);
    }
    halt.hidden = !current;
    if (halt.disabled !== !!current?.stop) halt.disabled = !!current?.stop;
    for (const cell of tree.querySelectorAll('.breach-action-cell')) {
      const original = cell.querySelector('button:not(.fp-birth)');
      if (!original) continue;
      let button = cell.querySelector('.fp-birth');
      if (!button) {
        button = document.createElement('button');
        button.type = 'button';
        button.className = original.className;
        button.classList.add('fp-birth', 'ant-btn', 'ant-btn-sm', 'ant-btn-primary');
        button.textContent = '连续培育';
        button.onclick = () => start(cell.closest('.breach-row'));
        original.after(button);
      }
      const disabled = !!current || original.disabled || page.getAttribute('aria-busy') === 'true';
      if (button.disabled !== disabled) button.disabled = disabled;
    }
    rememberExchange(page, id);
  }

  document.addEventListener('click', event=>{
    if (!current || !(event.target instanceof Element)) return;
    if (event.target.closest('.breach-page button:not(.fp-birth)') && !strip.contains(event.target)) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  },true);
  new MutationObserver(records=>{
    if (records.some(({target,addedNodes})=>target.parentElement?.closest('.breach-page') ||
        target.matches?.('.breach-page') || [...addedNodes].some(node=>node.matches?.('.breach-page') ||
        node.querySelector?.('.breach-page')))) mount();
  }).observe(document.body,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['disabled','aria-busy']});
  window.addEventListener('storage', mount);
  window.addEventListener('pagehide',()=>{if(current) stop(current)});
  mount();
})();
} catch (error) {
  console.error('[玩法整合包] breach.js 初始化失败', error);
}

try {
// 原版通货页保留手动开图。批量操作逐张选军团、补印记、合成，再决定是否入队。
(() => {
  'use strict';
  const factions = [
    ['帝国','EternalEmpire'], ['卡鲁','Karui'], ['马拉克斯','Maraketh'],
    ['圣堂','Templar'], ['瓦尔','Vaal']
  ];
  const storage = key => localStorage.getItem(key) || sessionStorage.getItem(key);
  const token = () => (storage('token') || '').replace(/^Bearer\s+/i, '');
  const character = () => storage('character_id');
  const valid = n => Number.isSafeInteger(n) && n >= 0;
  const panel = document.createElement('section');
  panel.className = 'fp-panel fp-legion';
  panel.setAttribute('aria-label','永战之域批量开图');
  panel.innerHTML = `
    <div class="fp-legion-line">
      <div class="fp-legion-count" role="group" aria-label="每图印记数">
        每图印记<span>${[1,2,3,4,5].map(n=>`<button type="button" data-count="${n}" aria-pressed="${n===5}">${n}</button>`).join('')}</span>
      </div>
      <label>开图 <input class="ant-input ant-input-sm" type="number" inputmode="numeric" min="1" step="1" value="1" aria-label="开图张数"> 张</label>
      <button type="button" class="ant-btn ant-btn-sm ant-btn-primary" data-start>开图入队</button>
      <button type="button" class="ant-btn ant-btn-sm ant-btn-dangerous" data-stop hidden>停止</button>
    </div>
    <output role="status"></output>`;
  const counts = [...panel.querySelectorAll('[data-count]')];
  const amount = panel.querySelector('input');
  const start = panel.querySelector('[data-start]'), stop = panel.querySelector('[data-stop]');
  const output = panel.querySelector('output');
  let owner, active, count = 5;

  function draw() {
    const invalid = !valid(amount.valueAsNumber) || !amount.valueAsNumber;
    for (const button of counts) {
      button.disabled = !!active;
      button.setAttribute('aria-pressed', String(Number(button.dataset.count) === count));
    }
    amount.disabled = !!active;
    start.hidden = !!active;
    stop.hidden = !active;
    stop.disabled = !!active?.cancelled;
    start.disabled = !!active || count < 2 || invalid;
    output.textContent = count < 2 ? '游戏要求至少 2 枚不同印记' : invalid ? '开图张数须为正整数' : '';
  }
  for (const button of counts) button.onclick = () => { count = Number(button.dataset.count); draw(); };
  amount.oninput = draw;
  function check(job) {
    if (!job.id || !job.auth || job.id !== character() || job.auth !== token()) throw Error('角色或登录状态已变更');
    if (job.cancelled || !panel.isConnected || job.host !== panel.parentElement) throw Error('已停止');
  }
  const {request} = packRequests(check);
  async function read(job,path) {
    const result = await request(job,path);
    check(job);
    return result;
  }
  async function inventory(job) {
    const data = await read(job,'character/currency?refresh=true');
    if (data?.characterId !== job.id) throw Error('无法核对当前角色');
    return factions.map(([name,key],i) => {
      const item = 280+i, shard = 275+i;
      const owned = data.legionStacks?.[item], shards = data.legionStacks?.[shard];
      if (!valid(owned) || !valid(shards)) throw Error('印记或裂片库存不完整');
      return {name,key,item,shard,owned,shards,total:owned*100+shards};
    });
  }
  function select(stock,n) {
    // 先按裂片等价值排序，保留不足 100 的余数。同值优先用现成印记。
    const picks = stock.filter(r=>r.total>=100)
      .sort((a,b)=>b.total-a.total || b.owned-a.owned || a.item-b.item).slice(0,n);
    if (picks.length !== n) {
      const missing = stock.filter(r=>r.total<100).map(r=>r.name+'差'+(100-r.total)+'裂片');
      throw Error('仅够 '+picks.length+' 军，'+missing.join('、'));
    }
    return picks.sort((a,b)=>a.item-b.item);
  }
  function progress(job,text) {
    if (owner === job.id && job.id === character()) output.textContent =
      `已开 ${job.created}/${job.limit} · 入队 ${job.queued} · 背包 ${job.stored} · ${text}`;
  }
  async function makeMap(job) {
    let stock = await inventory(job);
    const picks = select(stock,job.count);
    const missing = picks.filter(r=>!r.owned);
    if (missing.length) {
      job.shop ??= await read(job,'shop');
      for (const {item,shard,name} of missing) {
        const offers = job.shop.filter(x=>x.type===2 && x.itemId===String(item));
        const price = offers[0]?.price;
        if (offers.length!==1 || price?.[shard]!==100 || Object.keys(price).length!==1)
          throw Error(name+'兑换价格已变化');
      }
    }
    for (const {item,name} of missing) {
      const before = stock[item-280];
      if (before.owned || before.shards < 100) throw Error('库存已变化，请重新开图');
      progress(job,'兑换'+name+'印记');
      job.pending = name+'印记兑换';
      job.touched = true;
      await request(job,'shop/buy',{itemId:String(item), quantity:1});
      stock = await inventory(job);
      const now = stock[item-280];
      if (now.owned!==1 || now.shards!==before.shards-100) throw Error('兑换数量异常');
      job.pending = '';
    }
    const emblems = picks.map(r=>r.item);
    if (select(stock,job.count).some((r,i)=>r.item!==emblems[i] || !r.owned))
      throw Error('印记库存已变化，请重新开图');
    progress(job,'合成'+picks.map(r=>r.name).join('、'));
    job.pending = '地图合成';
    job.touched = true;
    const map = await request(job,'legion/domain',{emblems});
    const id = map?._id?.$oid;
    const expected = 'legion_domain:'+picks.map(r=>r.key).join('+');
    if (!/^[a-f\d]{24}$/i.test(id) || map?.base_map?.id !== expected || job.ids.has(id))
      throw Error('未能核对新地图');
    job.ids.add(id);
    job.created++;
    job.pending = '';
    job.stored++;
    return id;
  }
  function queued(d,id) {
    return d?.active?.map?.id === id || d?.queue?.some(m=>m.id===id);
  }
  async function enqueue(job,id) {
    progress(job,'检查队列');
    const d = await read(job,'atlas/session');
    if (!Array.isArray(d?.queue) || !valid(d.queueMax) || !d.queueMax) throw Error('队列容量未知，地图留在背包');
    if (!queued(d,id)) {
      if (d.queue.length >= d.queueMax) return;
      const first = d.queue[0];
      const body = {mapId:id, influence:first?.influence ?? d.active?.influence ?? 'none'};
      // 只继承刷图策略，不复制普通地图的目的地、丝线或消耗类覆盖。
      if (first?.strategyOverride) body.strategyOverride = first.strategyOverride;
      else if (!first && d.active?.strategy) body.strategyOverride = {mode:'custom',strategy:d.active.strategy};
      progress(job,'正在入队');
      job.pending = '入队';
      job.stored--;
      let result;
      try {
        result = await request(job,'atlas/queue',body);
      } catch (error) {
        // 可能在查询和入队之间被填满。只读核对，不重复提交。
        const latest = await read(job,'atlas/session');
        if (!queued(latest,id) && latest.queue?.length >= latest.queueMax) {
          const bag = await read(job,'atlas/backpack?page=1&pageSize=100&excludeQueued=true&keyword='+encodeURIComponent('永战之域'));
          if (bag.maps?.some(m=>m.id===id)) {
            job.stored++;
            job.pending = '';
            return;
          }
        }
        if (!queued(latest,id)) throw error;
        result = latest;
      }
      if (!queued(result,id) && !queued(await read(job,'atlas/session'),id)) throw Error('未确认入队');
      job.pending = '';
    } else job.stored--;
    job.queued++;
  }
  function cancel() {
    if (!active) return;
    active.cancelled = true;
    stop.disabled = true;
    progress(active,'正在停止…');
  }
  async function run(job) {
    if (active || owner!==job.id || job.count<2 || job.count>5 || !valid(job.limit) || !job.limit) return;
    active = job;
    draw();
    let message = '完成';
    try {
      while (job.created < job.limit) {
        progress(job,'核对库存');
        const id = await makeMap(job);
        await enqueue(job,id);
        if (job.created < job.limit) await new Promise(resolve=>setTimeout(resolve,350));
      }
    } catch (error) {
      message = error.message + (job.pending ? '。'+job.pending+'结果待核对，请勿重复提交' : '');
    } finally {
      active = null;
      draw();
      if (owner===job.id && job.id===character() && job.auth===token()) {
        progress(job,message);
        if (job.touched) {
          const bar = panel.closest('.currency-columns')?.previousElementSibling;
          const button = bar?.matches('.tool-box') && [...bar.querySelectorAll('button')].find(b=>b.textContent.trim()==='刷新');
          if (button) button.click();
          else window.PubSub?.publish?.('currencyChanged');
          if (job.created || job.pending==='地图合成') {
            window.PubSub?.publish?.('backpackChanged');
            window.PubSub?.publish?.('atlasMapChanged');
          }
        }
      }
    }
  }
  stop.onclick = cancel;
  start.onclick = () => {
    if (active || start.disabled) return;
    const job = {id:owner,auth:token(),host:panel.parentElement,count,limit:amount.valueAsNumber,
      created:0,queued:0,stored:0,ids:new Set()};
    packTasks.run('legion',{title:'永战之域开图',nodes:[output],anchor:panel,cancel},()=>run(job));
  };
  function mount() {
    const host = document.querySelector('.currency .legion-domain');
    const id = character();
    if (panel.parentElement===host && owner===id) return;
    cancel();
    owner = id;
    count = 5;
    amount.value = 1;
    panel.remove();
    draw();
    if (host && id) host.append(panel);
  }
  new MutationObserver(records => {
    if ((panel.parentElement && (!panel.isConnected || owner!==character())) ||
      (!panel.parentElement && records.some(r=>[...r.addedNodes].some(n=>
        n.matches?.('.legion-domain') || n.querySelector?.('.legion-domain'))))) mount();
  }).observe(document.body,{childList:true,subtree:true});
  window.addEventListener('storage',mount);
  window.addEventListener('pagehide',cancel);
  mount();
})();
} catch (error) {
  console.error('[玩法整合包] legion.js 初始化失败', error);
}

// FPOE夺宝奇兵助手.user.js · 1.0.0
try {
(() => {
  'use strict';

  // 1.0.0 自动契约优先培养高上限伙伴，全满后选技能最高者，契约和偏厅等待战斗结算，中断自动续战，撤离失败记录消耗并继续，支持按契约奖励房和蓝图主题多选，匹配满 20 张后可跑完所选蓝图再回契约。支持配装、切页续跑、429 重试和四种收益统计。启动时读取一次原版保留规则，按规则分别清理契约新装备、普通地图和技能石。技能石按掉落数量优先丢同名 1 级中品质最低的，可丢旧宝石。装备可另设物等上限，展柜附魔黄装按部位和附魔核对。清理异常跳过本批，限流或读取状态临时失败后自动续跑。收益和展柜显示 106 种精华的原名与等级。展柜支持阿克顿，另支持低酿腰带等 63 种实验基底的优先选择，未收录基底按未选处理。已选顺位未命中时先保留未收录的仿品暗金，再保留通货，两者都没有时可先丢暗金、再选黄装，无法确认则保留并继续。
  const panelId = 'fpoe-heist-assistant';
  const styleId = `${panelId}-style`;
  const stopId = `${panelId}-stop`;
  if (document.getElementById(styleId) || document.getElementById(panelId)) return;
  const capacity = 40;
  const blueprintThreshold = 20;
  const wingCost = 350;
  const retryDelays = [5000, 15000, 30000];
  const goldId = '65';
  const markerId = '507';
  const gearSlots = [
    ['tool', '工具'], ['brooch', '胸针'], ['cloak', '斗篷'], ['weapon', '武器']
  ];
  const gearAffixes = [
    ['duplicateRewardChancePercent', '复制奖励 / 每 1%', 3],
    ['quantityIncreasePercent', '物品数量 / 每 1%', 2],
    ['rarityIncreasePercent', '物品稀有度 / 每 1%', 1],
    ['alertReductionPercent', '警报降低 / 每 1%', 1],
    ['extraChests', '额外宝箱 / 每 1 个', 10]
  ];
  const heistTabs = [
    ['contracts', '契约与瓦卡诺'], ['blueprints', '夺宝蓝图'], ['rogues', '盗贼伙伴与装备']
  ];
  const roomNames = {
    Currency:'通货', DivinationCards:'命运卡', Threads:'异界丝线', Gold:'金币', Maps:'异界地图', Gems:'技能宝石',
    Harbinger:'先驱', Essences:'精华', Fossils:'化石', Blight:'菌潮', Delirium:'惊悸迷雾', Catalysts:'催化剂',
    Legion:'军团', Abyss:'深渊', Breach:'裂隙', Fragments:'碎片', Uniques:'传奇', Trinkets:'饰品',
    Armour:'护甲', Weapon:'武器', Generic:'杂项'
  };
  const blueprintThemes = ['仿品传奇', '实验基底', '珍品展柜'];
  // 正式服 /api/equipment/essence/catalog 的 currencyType 和 name，保留原版等级。
  const essenceNames = {
    89: "憎恨之低语精华 (T7)", 90: "憎恨之呢喃精华 (T6)", 91: "憎恨之啼泣精华 (T5)", 92: "憎恨之哀嚎精华 (T4)",
    93: "憎恨之咆哮精华 (T3)", 94: "憎恨之尖啸精华 (T2)", 95: "憎恨之破空精华 (T1)", 96: "悲痛之低语精华 (T7)",
    97: "悲痛之呢喃精华 (T6)", 98: "悲痛之啼泣精华 (T5)", 99: "悲痛之哀嚎精华 (T4)", 100: "悲痛之咆哮精华 (T3)",
    101: "悲痛之尖啸精华 (T2)", 102: "悲痛之破空精华 (T1)", 103: "贪婪之低语精华 (T7)", 104: "贪婪之呢喃精华 (T6)",
    105: "贪婪之啼泣精华 (T5)", 106: "贪婪之哀嚎精华 (T4)", 107: "贪婪之咆哮精华 (T3)", 108: "贪婪之尖啸精华 (T2)",
    109: "贪婪之破空精华 (T1)", 110: "轻视之低语精华 (T7)", 111: "轻视之呢喃精华 (T6)", 112: "轻视之啼泣精华 (T5)",
    113: "轻视之哀嚎精华 (T4)", 114: "轻视之咆哮精华 (T3)", 115: "轻视之尖啸精华 (T2)", 116: "轻视之破空精华 (T1)",
    117: "哀惜之呢喃精华 (T6)", 118: "哀惜之啼泣精华 (T5)", 119: "哀惜之哀嚎精华 (T4)", 120: "哀惜之咆哮精华 (T3)",
    121: "哀惜之尖啸精华 (T2)", 122: "哀惜之破空精华 (T1)", 123: "愤怒之呢喃精华 (T6)", 124: "愤怒之啼泣精华 (T5)",
    125: "愤怒之哀嚎精华 (T4)", 126: "愤怒之咆哮精华 (T3)", 127: "愤怒之尖啸精华 (T2)", 128: "愤怒之破空精华 (T1)",
    129: "折磨之呢喃精华 (T6)", 130: "折磨之啼泣精华 (T5)", 131: "折磨之哀嚎精华 (T4)", 132: "折磨之咆哮精华 (T3)",
    133: "折磨之尖啸精华 (T2)", 134: "折磨之破空精华 (T1)", 135: "恐惧之呢喃精华 (T6)", 136: "恐惧之啼泣精华 (T5)",
    137: "恐惧之哀嚎精华 (T4)", 138: "恐惧之咆哮精华 (T3)", 139: "恐惧之尖啸精华 (T2)", 140: "恐惧之破空精华 (T1)",
    141: "苦难之啼泣精华 (T5)", 142: "苦难之哀嚎精华 (T4)", 143: "苦难之咆哮精华 (T3)", 144: "苦难之尖啸精华 (T2)",
    145: "苦难之破空精华 (T1)", 146: "肆虐之啼泣精华 (T5)", 147: "肆虐之哀嚎精华 (T4)", 148: "肆虐之咆哮精华 (T3)",
    149: "肆虐之尖啸精华 (T2)", 150: "肆虐之破空精华 (T1)", 151: "雷霆之啼泣精华 (T5)", 152: "雷霆之哀嚎精华 (T4)",
    153: "雷霆之咆哮精华 (T3)", 154: "雷霆之尖啸精华 (T2)", 155: "雷霆之破空精华 (T1)", 156: "疑惑之啼泣精华 (T5)",
    157: "疑惑之哀嚎精华 (T4)", 158: "疑惑之咆哮精华 (T3)", 159: "疑惑之尖啸精华 (T2)", 160: "疑惑之破空精华 (T1)",
    161: "煎熬之哀嚎精华 (T4)", 162: "煎熬之咆哮精华 (T3)", 163: "煎熬之尖啸精华 (T2)", 164: "煎熬之破空精华 (T1)",
    165: "厌恶之哀嚎精华 (T4)", 166: "厌恶之咆哮精华 (T3)", 167: "厌恶之尖啸精华 (T2)", 168: "厌恶之破空精华 (T1)",
    169: "刻毒之哀嚎精华 (T4)", 170: "刻毒之咆哮精华 (T3)", 171: "刻毒之尖啸精华 (T2)", 172: "刻毒之破空精华 (T1)",
    173: "热情之哀嚎精华 (T4)", 174: "热情之咆哮精华 (T3)", 175: "热情之尖啸精华 (T2)", 176: "热情之破空精华 (T1)",
    177: "凄惨之咆哮精华 (T3)", 178: "凄惨之尖啸精华 (T2)", 179: "凄惨之破空精华 (T1)", 180: "忌惮之咆哮精华 (T3)",
    181: "忌惮之尖啸精华 (T2)", 182: "忌惮之破空精华 (T1)", 183: "傲视之咆哮精华 (T3)", 184: "傲视之尖啸精华 (T2)",
    185: "傲视之破空精华 (T1)", 186: "忌妒之咆哮精华 (T3)", 187: "忌妒之尖啸精华 (T2)", 188: "忌妒之破空精华 (T1)",
    189: "浮夸精华 (T0)", 190: "错乱精华 (T0)", 191: "极恐精华 (T0)", 192: "谵妄精华 (T0)",
    193: "哀恸精华", 370: "诡计精华 (T0)"
  };
  // 正式服通货编号，未收录的编号仍显示数量。
  const currencyNames = {
    ...essenceNames,
    1: "工匠石", 2: "幻色石", 3: "链结石", 4: "蜕变石", 5: "机会石",
    6: "点金石", 7: "增幅石", 8: "改造石", 9: "崇高石", 10: "混沌石",
    11: "富豪石", 12: "重铸石", 13: "神圣石", 14: "瓦尔宝珠", 15: "卡兰德的魔镜",
    16: "磨刀石", 17: "护甲片", 18: "剥离石", 19: "破溃宝珠", 20: "狂野紫晶命能",
    21: "活性黄晶命能", 22: "原始蓝晶命能", 23: "神圣白晶命能", 24: "猛烈催化剂", 25: "灌注催化剂",
    26: "研磨催化剂", 27: "回火催化剂", 28: "丰沃催化剂", 29: "棱光催化剂", 30: "内在催化剂",
    31: "有害催化剂", 32: "加速催化剂", 33: "不稳定的催化剂", 34: "玻璃弹珠", 35: "灌顶石",
    36: "启明石", 37: "祝福石", 38: "宝石匠的棱镜", 39: "辛格拉的发辫", 40: "倒映薄雾",
    41: "污秽催化剂", 42: "左旋催化剂", 43: "右旋催化剂", 44: "知识卷轴", 45: "清澈圣油",
    46: "墨色圣油", 47: "琥珀圣油", 48: "翠绿圣油", 49: "水蓝圣油", 50: "天蓝圣油",
    51: "靛青圣油", 52: "紫色圣油", 53: "绯红圣油", 54: "漆黑圣油", 55: "乳白圣油",
    56: "白银圣油", 57: "金色圣油", 58: "虹彩圣油", 59: "污秽圣油", 60: "反光圣油",
    61: "无常瓦尔宝珠", 62: "费斯特的透镜", 63: "裁剪石", 64: "憎恨结晶", 65: "金币",
    66: "奇术魔尘", 67: "次级古灵余烬", 68: "高级古灵余烬", 69: "上级古灵余烬", 70: "卓越古灵余烬",
    71: "次级古灵溶液", 72: "高级古灵溶液", 73: "上级古灵溶液", 74: "卓越古灵溶液", 75: "古灵混沌石",
    76: "古灵崇高石", 77: "古灵剥离石", 78: "冲突石", 79: "塑界者的崇高石", 80: "裂界者的崇高石",
    81: "圣战者的崇高石", 82: "救赎者的崇高石", 83: "督军的崇高石", 84: "觉醒者之石", 85: "猎人的崇高石",
    86: "统御宝珠", 87: "加密崇高石", 88: "加密混沌石", 194: "未知的命运卡", 195: "卡兰德的魔镜碎片",
    196: "白化的羽毛", 250: "磨损丝线", 251: "粉碎石", 252: "深渊丝线", 253: "猎魔丝线",
    254: "背叛者丝线", 255: "菌潮丝线", 256: "裂隙丝线", 257: "先祖秘藏丝线", 258: "穿越丝线",
    259: "军团丝线", 260: "驱灵仪式丝线", 261: "致命贪婪丝线", 262: "崇神石", 275: "永恒帝国裂片",
    276: "永恒卡鲁裂片", 277: "永恒马拉克斯裂片", 278: "永恒圣堂裂片", 279: "永恒瓦尔裂片", 280: "永恒帝国印记",
    281: "永恒卡鲁印记", 282: "永恒马拉克斯印记", 283: "永恒圣堂印记", 284: "永恒瓦尔印记", 287: "连接预兆",
    288: "珠宝商预兆", 289: "三色预兆", 290: "命运预兆", 322: "卓越裂环神器", 323: "卓越黑镰神器",
    324: "卓越教团神器", 325: "卓越烈日神器", 326: "骨牌", 327: "异域铸币", 328: "废金属",
    329: "葬礼徽章", 400: "污秽幻色石", 401: "污秽链结石", 402: "污秽工匠石", 403: "污秽混沌石",
    404: "污秽崇高石", 405: "污秽神秘石", 406: "污秽护甲片", 407: "污秽磨刀石", 408: "污染神泪",
    409: "虫脑腺体", 410: "折射之雾", 411: "梦魇拟像裂片", 420: "铭记石", 421: "解析石",
    422: "意念石", 423: "孤寂之回忆", 424: "创伤之回忆", 425: "敬仰之回忆", 426: "孤寂之回响",
    427: "创伤之回响", 428: "敬仰之回响", 445: "女神祭品", 446: "女神贡品", 447: "女神之礼",
    448: "女神祭献", 449: "远古石", 450: "后悔石", 470: "征用之贤主钉", 471: "激增之贤主钉",
    472: "神恩之贤主钉", 473: "丝线之贤主钉", 474: "贪婪之贤主钉", 480: "暗光星盘", 481: "贪婪星盘",
    482: "真菌星盘", 483: "永恒星盘", 484: "符文星盘", 485: "混沌星盘", 486: "无名星盘",
    487: "野性星盘", 488: "不朽星盘", 489: "皇家星盘", 490: "回城卷轴", 505: "瓦尔多的谜之匣",
    506: "圣物厅钥匙：虚空血脉", 507: "赏金猎人印记", 550: "库勒马克之不灭余烬", 551: "炫灿之不灭余烬", 552: "传播之不灭余烬",
    553: "血肉之不灭余烬", 554: "荒林之不灭余烬", 555: "虚无之不灭余烬", 556: "亮丽之不灭余烬", 557: "蟾蜍之不灭余烬",
    558: "回廊之不灭余烬", 559: "万众之不灭余烬", 560: "神圣之不灭余烬", 632: "禁灵之瓶", 633: "回火石",
    634: "精油淬炼", 635: "破溃碎片", 636: "力量灵魂核心", 637: "灵巧灵魂核心", 638: "才智灵魂核心",
    639: "不稳定灵魂核心", 640: "皇家尊容", 641: "秽生增幅石", 642: "秽生富豪石", 643: "秽生崇高石",
    644: "薛斯的血肉", 645: "巨灵触碰瓦尔宝珠", 646: "漆黑巴雅", 647: "阿法鲁德雾隐水晶", 648: "神圣花朵",
    649: "谒王之约", 650: "先驱石", 651: "地平石", 652: "束缚石", 653: "污秽祝福",
    654: "瓦尔之相·野心", 655: "瓦尔之相·好奇", 656: "瓦尔之相·协力", 657: "瓦尔之相·华美"
  };
  // 仅供展柜目录显示。普通通货沿用圣所的常用顺序，其他类别按原版编号、档位排列。
  const currencySections = [
    ['普通通货', ['any', 15, 195, 39, 19, 635, 262, 13, 9, 61, 449, 18, 10, 8, 40, 34, 38,
      12, 14, 450, 11, 3, 6, 1, 2, 7, 5, 4, 17, 16, 37, 35, 36, 62, 63, 251, 490, 44]],
    ['催化剂', [24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 41, 42, 43]],
    ['菌潮圣油', [45, 46, 47, 48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 58, 59, 60, 634]],
    ['势力通货', [79, 80, 81, 82, 83, 85, 84, 86]],
    ['古灵通货', [67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77, 78]],
    ['加密通货', [87, 88]],
    ['精华', Object.keys(essenceNames)],
    ['超越通货', [400, 401, 402, 403, 404, 405, 406, 407, 408]],
    ['先驱通货', [650, 651, 652]],
    ['命能', [20, 21, 22, 23, 64]],
    ['丝线', [250, 252, 253, 254, 255, 256, 257, 258, 259, 260, 261]],
    ['星盘', [480, 481, 482, 483, 484, 485, 486, 487, 488, 489]],
    ['贤主钉', [470, 471, 472, 473, 474]],
    ['不灭余烬', [550, 551, 552, 553, 554, 555, 556, 557, 558, 559, 560]],
    ['升华试炼', [445, 446, 447, 448]],
    ['惊悸迷雾', [410, 411]],
    ['回忆', [420, 421, 422, 423, 424, 425, 426, 427, 428]],
    ['军团', [275, 276, 277, 278, 279, 280, 281, 282, 283, 284]],
    ['先祖秘藏', [322, 323, 324, 325, 326, 327, 328, 329]],
    ['预兆', [287, 288, 289, 290]],
    ['灵魂核心', [636, 637, 638, 639]],
    ['秽生通货', [641, 642, 643]],
    ['瓦尔之相', [654, 655, 656, 657]],
    ['夺宝奇兵', [507]],
    ['其他通货', [194, 65, 66, 196, 409, 505, 506, 632, 633, 640, 644, 645, 646, 647, 648, 649, 653]]
  ];
  const revealers = [
    ['gianna', '吉安娜', 0.55], ['niles', '奈尔斯', 0.9], ['whakano', '瓦卡诺', 1]
  ];
  // 暗金装备数据.generated.json 的仿品地图，图鉴装备接口未收录。
  const replicaMaps = [
    ['脑层【仿品】', 'Replica Cortex', '赝品．深沉記憶'],
    ['沉沦之间【仿品】', 'Replica Poorjoy’s Asylum', '苦行之域'],
    ['阿尔伦神柱【仿品】', 'Replica Pillars of Arun', '阿伦之柱']
  ];
  const format = value => value.toLocaleString('zh-CN');
  const amount = value => Number.isSafeInteger(value) && value >= 0;
  const onHeist = () => /^\/heist\/?$/.test(location.pathname);
  const heistPage = () => onHeist() ? document.querySelector('main.heist-page') : null;
  const settingKey = (id, key) => `${panelId}:${key}:${id}`;
  const role = () => ({
    id: localStorage.getItem('character_id') || sessionStorage.getItem('character_id'),
    token: (localStorage.getItem('token') || sessionStorage.getItem('token') || '').replace(/^Bearer\s+/i, '')
  });
  const sameRole = expected => {
    const current = role();
    return current.id === expected.id && current.token === expected.token;
  };

  const panel = document.createElement('section');
  panel.id = panelId;
  panel.setAttribute('aria-label', '夺宝奇兵助手');
  panel.innerHTML = `
    <div data-mode="contracts">
      <div class="fpoe-heist-controls">
        <label>金币下限 <input type="number" min="0" step="1" placeholder="请输入" data-gold-floor></label>
        <label><input type="checkbox" data-auto-blueprints checked>满 ${blueprintThreshold} 张自动跑蓝图</label>
        <button type="button" data-start title="优先培养契约所需技能上限高的伙伴，同上限先练当前等级高的伙伴。全部满级后，选该技能等级最高的伙伴。">自动契约</button>
      </div>
      <details data-type-filter="contract">
        <summary>契约奖励类型 · <span>不限</span></summary>
        <fieldset>
          <div class="fpoe-heist-controls">
            <button type="button" data-clear-types>不限</button>
            <span class="league-muted">命中任一奖励房即可出击或购买。无匹配时仍会在金币下限内刷新商店。</span>
          </div>
          <div data-type-options></div>
        </fieldset>
      </details>
      <div class="fpoe-heist-controls" data-contract-cleanup style="margin-top:8px">
        <label><input type="checkbox" data-contract-discard>自动丢弃契约装备</label>
        <label>物等 ≤ <input type="number" min="1" step="1" placeholder="不限" data-contract-level></label>
        <span class="league-muted">只清理未命中原版保留规则的契约新装备，含暗金，不含伙伴装备。物等留空不限，丢弃不可恢复。</span>
      </div>
      <div class="fpoe-heist-controls" data-contract-maps style="margin-top:8px">
        <label><input type="checkbox" data-discard-maps>自动丢弃契约地图</label>
        <span class="league-muted">只清理未命中规则的契约额外普通地图，保留仿品和特殊地图。</span>
      </div>
      <div class="fpoe-heist-controls" data-contract-gems style="margin-top:8px">
        <label><input type="checkbox" data-discard-gems>自动丢弃契约技能石</label>
        <span class="league-muted">未命中规则时，按掉落数量丢弃同名 1 级技能石，品质最低的优先，可能丢弃背包旧宝石。</span>
      </div>
      <p class="league-muted">启动时读取一次原版保留规则，修改后下次启动生效。未设置对应规则时全部保留。</p>
    </div>
    <div data-mode="blueprints" hidden>
      <div class="fpoe-heist-controls">
        <label>印记下限 <input type="number" min="0" step="1" placeholder="请输入" data-marker-floor></label>
        <button type="button" data-blueprint>自动蓝图</button>
      </div>
      <details data-type-filter="blueprint">
        <summary>蓝图奖励类型 · <span>不限</span></summary>
        <fieldset>
          <div class="fpoe-heist-controls">
            <button type="button" data-clear-types>不限</button>
            <button type="button" data-read-themes>读取库存类型</button>
            <span class="league-muted" data-theme-info></span>
          </div>
          <div data-type-options></div>
          <span class="league-muted">蓝图命中任一主题即可，联动只计匹配的蓝图。同一张蓝图可含多个主题，实际展品以开柜为准。</span>
        </fieldset>
      </details>
      <details data-replica-details>
        <summary>展柜优先选择 · 暗金、黄装与通货</summary>
        <fieldset>
          <div class="fpoe-heist-controls">
            <select data-reward-filter aria-label="展品分类">
              <option value="">全部展品</option><option value="selected">已选顺位</option>
              <option value="replica">暗金及仿品地图</option><option value="rare">黄装及实验基底</option>
              <option value="currency">通货</option>
            </select>
            <select data-currency-filter aria-label="通货分类" hidden><option value="">全部通货</option></select>
            <input type="search" aria-label="搜索展品" placeholder="搜索名称、基底或通货">
            <button type="button" data-replica-all>全选</button>
            <button type="button" data-replica-none>全不选</button>
            <span data-replica-status></span>
            <span>顺位越小越先领取</span>
          </div>
          <div data-replica-list></div>
          <p class="league-muted">先按已选顺位领取。未命中时，优先保留第一件未收录的仿品暗金（含仿品地图），其次保留第一份通货。未收录的实验基底按未选处理。</p>
          <p><label><input type="checkbox" data-discard-first>五件均未命中，且没有未收录的仿品暗金或通货时，领取并丢弃第一件暗金，没有暗金则选第一件黄装</label></p>
          <p class="league-muted">只丢弃能唯一确认的新物品。无法确认或物品受保护时，保留并继续。</p>
        </fieldset>
      </details>
    </div>
    <div data-mode="rogues" hidden>
      <button type="button" data-equip>一键装备</button>
      <details data-gear-settings>
        <summary>盗贼装备评分</summary>
        <fieldset class="fpoe-heist-controls">
          ${gearAffixes.map(([field, label, value]) =>
            `<label>${label} <input type="number" min="0" step="any" value="${value}" data-affix="${field}"></label>`).join('')}
        </fieldset>
        <p>词缀数值乘对应分数后相加。同槽位按技能等级分配，优先填满空位。</p>
      </details>
    </div>
    <details data-earnings>
      <summary>收益统计</summary>
      <label>统计范围
        <select aria-label="收益范围">
          <option value="run">本轮</option>
          <option value="total" selected>累计</option>
          <option value="contract">契约</option>
          <option value="blueprint">蓝图</option>
        </select>
      </label>
      <p data-earnings-overview></p>
      <p data-earnings-balances></p>
      <div data-earnings-rows></div>
    </details>
    <p role="status"></p>
    <p data-summary hidden></p>
  `;
  
  const stopButton = document.createElement('button');
  stopButton.id = stopId;
  stopButton.type = 'button';
  stopButton.dataset.stop = '';
  stopButton.textContent = '停止';
  stopButton.hidden = true;
  packPanel(panel, '夺宝奇兵助手', stopButton);
  const floorInput = panel.querySelector('[data-gold-floor]');
  const autoBlueprints = panel.querySelector('[data-auto-blueprints]');
  const contractDiscard = panel.querySelector('[data-contract-discard]');
  const contractLevel = panel.querySelector('[data-contract-level]');
  const discardMaps = panel.querySelector('[data-discard-maps]');
  const discardGems = panel.querySelector('[data-discard-gems]');
  const markerInput = panel.querySelector('[data-marker-floor]');
  const startButton = panel.querySelector('[data-start]');
  const blueprintButton = panel.querySelector('[data-blueprint]');
  const equipButton = panel.querySelector('[data-equip]');
  const gearSettings = panel.querySelector('[data-gear-settings] fieldset');
  const gearInputs = [...gearSettings.querySelectorAll('input')];
  const modeSections = [...panel.querySelectorAll('[data-mode]')];
  const status = panel.querySelector('[role="status"]');
  const summary = panel.querySelector('[data-summary]');
  const replicaDetails = panel.querySelector('[data-replica-details]');
  const replicaSettings = replicaDetails.querySelector('fieldset');
  const replicaSearch = panel.querySelector('input[type="search"]');
  const rewardFilter = panel.querySelector('[data-reward-filter]');
  const currencyFilter = panel.querySelector('[data-currency-filter]');
  const discardFirst = panel.querySelector('[data-discard-first]');
  const replicaList = panel.querySelector('[data-replica-list]');
  const replicaStatus = panel.querySelector('[data-replica-status]');
  const earningsDetails = panel.querySelector('[data-earnings]');
  const earningsScope = earningsDetails.querySelector('select');
  const earningsOverview = earningsDetails.querySelector('[data-earnings-overview]');
  const earningsBalances = earningsDetails.querySelector('[data-earnings-balances]');
  const earningsRows = earningsDetails.querySelector('[data-earnings-rows]');
  let active = null;
  let cooldownUntil = 0;
  let shownRole;
  const typeFilters = [...panel.querySelectorAll('[data-type-filter]')];
  const readThemes = panel.querySelector('[data-read-themes]');
  const themeInfo = panel.querySelector('[data-theme-info]');
  let themePreview;
  const typeOptions = kind => panel.querySelector(`[data-type-filter="${kind}"] [data-type-options]`);
  const selectedTypes = kind => new Set([...typeOptions(kind).querySelectorAll('input:checked')].map(input => input.value));
  const matchesContract = (contract, types) => !types.size ||
    (Array.isArray(contract?.rewardRooms) && contract.rewardRooms.some(room => types.has(room)));
  function blueprintTypes(blueprint) {
    const themes = typeof blueprint.theme === 'string' ? blueprint.theme.split(/[/／]/).map(s => s.trim()).filter(Boolean) : [];
    const rooms = Array.isArray(blueprint.rewardRooms) ? blueprint.rewardRooms.filter(room => typeof room === 'string') : [];
    return [...new Set([...themes, ...rooms.map(room => Object.hasOwn(roomNames, room) ? roomNames[room] : room)])];
  }
  const matchesBlueprint = (blueprint, types) => !types?.size || blueprintTypes(blueprint).some(type => types.has(type));

  function renderTypes(kind, selected, available = []) {
    const options = typeOptions(kind);
    const names = kind === 'contract' ? Object.keys(roomNames) : [...new Set([...blueprintThemes, ...available, ...selected])];
    options.replaceChildren(...names.map(name => {
      const label = document.createElement('label');
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.value = name;
      input.checked = selected.has(name);
      label.append(input, kind === 'contract' ? roomNames[name] : name);
      return label;
    }));
    updateTypeSummary(kind);
  }

  function updateTypeSummary(kind) {
    const selected = selectedTypes(kind);
    const names = [...selected].map(key => kind === 'contract' ? roomNames[key] : key);
    if (kind === 'blueprint' && themePreview) {
      const hits = themePreview.filter(plan => matchesBlueprint(plan, selected)).length;
      themeInfo.textContent = `匹配 ${hits} / ${themePreview.length} 张`;
    }
    typeOptions(kind).closest('details').querySelector('summary span').textContent =
      names.length > 3 ? names.slice(0, 3).join('、') + ` 等 ${names.length} 种` : names.join('、') || '不限';
  }

  for (const filter of typeFilters) {
    const kind = filter.dataset.typeFilter;
    const save = () => {
      updateTypeSummary(kind);
      if (shownRole) localStorage.setItem(settingKey(shownRole, kind + '-types'), JSON.stringify([...selectedTypes(kind)]));
    };
    filter.addEventListener('change', save);
    filter.querySelector('[data-clear-types]').addEventListener('click', () => {
      for (const input of filter.querySelectorAll('input')) input.checked = false;
      save();
    });
  }

  readThemes.addEventListener('click', async () => {
    const current = role();
    if (!current.id || !current.token || active) return;
    readThemes.disabled = true;
    themeInfo.textContent = '正在读取…';
    try {
      const view = await request('/api/heist', current);
      if (!sameRole(current) || active) return;
      const pending = pendingBlueprints(view);
      themePreview = pending;
      renderTypes('blueprint', selectedTypes('blueprint'), new Set(pending.flatMap(blueprintTypes)));
    } catch (error) {
      if (sameRole(current)) themeInfo.textContent = error.message;
    } finally {
      readThemes.disabled = false;
    }
  });
  let latestEarnings;
  let totalEarnings;
  let earningsSaveFailed = false;
  let catalogueState = '';
  let catalogueRequest;
  const defaultSelection = () => ({
    defaultSelected: true, exceptions: new Set(), order: [], extras: new Set(['currency:any']), discardFirst: false
  });
  let replicaSelection = defaultSelection();

  const normalizeReplica = name => typeof name === 'string' ? name.normalize('NFKC').toLowerCase()
    .replace(/[【】〖〗「」\[\]()：:'’_\-\s]/g, '').replace(/^(仿品(?:传奇)?|replica)|仿品$/g, '') : '';
  const mapAliases = new Map(replicaMaps.flatMap(names => names.map(name => [normalizeReplica(name), normalizeReplica(names[0])])));
  const replicaKey = name => {
    const key = normalizeReplica(name);
    return mapAliases.get(key) || key;
  };
  const replicaCatalogue = new Map(replicaMaps.map(([name]) => [replicaKey(name), name]));
  const defaultMapRanks = new Map([...replicaCatalogue.keys()].map((key, index) => [key, index]));
  // 实服展柜为 replicaUnique，但图鉴把阿克顿列为 boss_pool。仅补入已核实的展柜暗金。
  replicaCatalogue.set(replicaKey('阿克顿'), '阿克顿');
  // 按 FPOE 展柜和装备实物的 baseId 配对，不能从英文名称推导编号。
  const experimentalBases = {
    warstave_battery: '载荷之杖', warstave_capacity: '潜力之杖', warstave_eventuality: '潜能之杖',
    stave_transforming: '变形长杖', stave_exchange: '交换长杖', stave_accumulator: '蓄能长杖',
    wand_assembler: '装配法杖', wand_congregation: '集合法杖', wand_accumulator: '蓄能法杖',
    sceptre_oscillating: '摇摆短杖', sceptre_stabilising: '平稳短杖', sceptre_alternating: '变化短杖',
    claw_shadow_fang: '暗影之牙', claw_venom_fang: '恶毒之牙', claw_void_fang: '虚空之牙',
    dagger_flaying_knife: '折叠匕首', dagger_pneumatic_dagger: '冲压匕首', dagger_pneumatic_dagger_high: '气动匕首',
    rune_dagger_fire_blade: '火焰刀', rune_dagger_flash_fire: '闪火刀', rune_dagger_infernal_blade: '炼狱刀',
    axe_denial_axe: '否认斧', axe_madness_axe: '癫狂斧',
    two_hand_axe_prime_cleaver: '首要砍刀', two_hand_axe_keen_cleaver: '锋锐砍刀',
    sword_wild_blade: '无常魂刃', sword_anarchic_blade: '无序魂刃',
    two_hand_sword_rebuking: '责难刀', two_hand_sword_blasting: '爆破刀', two_hand_sword_banishing: '放逐刀',
    mace_bright_mace: '明亮锤', mace_crack_mace: '开裂锤', mace_storm_mace: '风雷锤',
    two_hand_mace_blunt_collector: '钝击之力凝聚器', two_hand_mace_ruin_amplifier: '破坏之力放大器',
    two_hand_mace_impact_diffuser: '冲击之力扩散器',
    bow_solarine: '多面弓', bow_foundry: '铸造弓', bow_solarian: '日裔弓',
    shield_str_heat_sink: '排热型塔盾', shield_str_magma: '熔岩塔盾', shield_str_thermal: '适热型塔盾',
    shield_dex_polar: '极地轻盾', shield_dex_cold_adapted: '适寒型轻盾',
    shield_int_exhausting: '力竭魔盾', shield_int_subsuming: '归纳魔盾', shield_int_adaptive: '适应型魔盾',
    belt_mechanical: '机关腰带',
    amulet_focus: '聚焦项链', amulet_rustic: '朴实项链', amulet_astrolabe: '星盘项链',
    ring_ground: '地线戒指', ring_gear: '齿轮戒指', ring_integrated: '集成戒指',
    ring_threaded: '螺纹戒指', ring_composite: '复合戒指', ring_ratcheting: '渐变戒指'
  };
  // 编年史 Equip_Experimented_Base_Types 和 Experimented_base_type 中尚无 FPOE 编号样本的基底。
  const experimentalNames = new Set(['低酿腰带', '警戒腰带', '吸热型轻盾', '凌虐斧', '莫测魂刃', '磨利砍刀']);
  const rareKinds = { thiefsTrinket: '盗贼饰品', enchantedWeapon: '附魔武器', enchantedArmour: '附魔胸甲' };
  for (const [kind, name] of Object.entries(rareKinds)) replicaCatalogue.set('rare:' + kind, name);
  replicaCatalogue.set('rare:tool', '盗贼工具');
  for (const [id, name] of Object.entries(experimentalBases)) replicaCatalogue.set('base:' + id, name + '（实验基底）');
  for (const name of experimentalNames) replicaCatalogue.set('base:name:' + name, name + '（实验基底）');
  for (const [id, name] of Object.entries(currencyNames)) replicaCatalogue.set('currency:' + id, name);
  replicaCatalogue.set('currency:any', '任意通货');
  const currencyDisplay = new Map();
  for (const [section, ids] of currencySections) {
    currencyFilter.add(new Option(section, section));
    for (const id of ids) currencyDisplay.set('currency:' + id, section);
  }
  for (const id of Object.keys(currencyNames)) {
    if (!currencyDisplay.has('currency:' + id)) currencyDisplay.set('currency:' + id, '其他通货');
  }
  const rewardGroup = key => key.startsWith('currency:') ? 'currency' :
    key.startsWith('rare:') || key.startsWith('base:') ? 'rare' : 'replica';
  const replicaSelected = (key, selection = replicaSelection) =>
    rewardGroup(key) === 'replica' ? selection.defaultSelected !== selection.exceptions.has(key) : selection.extras.has(key);

  function compareReplicaKeys(order) {
    const ranks = new Map(order.map((key, index) => [key, index]));
    const groupRank = key => key === 'currency:any' ? 3 : ({ replica: 0, rare: 1, currency: 2 })[rewardGroup(key)];
    return (left, right) => (ranks.get(left) ?? ranks.size) - (ranks.get(right) ?? ranks.size) ||
      groupRank(left) - groupRank(right) ||
      (defaultMapRanks.get(left) ?? defaultMapRanks.size) - (defaultMapRanks.get(right) ?? defaultMapRanks.size) ||
      (rewardGroup(left) === 'replica' ? left.localeCompare(right, 'zh-CN') :
        (replicaCatalogue.get(left) || left).localeCompare(replicaCatalogue.get(right) || right, 'zh-CN'));
  }

  function orderedReplicaKeys() {
    return [...new Set([...replicaCatalogue.keys(), ...replicaSelection.order])].sort(compareReplicaKeys(replicaSelection.order));
  }

  function updateReplicaCount() {
    const selected = [...replicaCatalogue.keys()].filter(key => replicaSelected(key)).length;
    replicaStatus.textContent = `已勾选 ${selected}/${replicaCatalogue.size}${catalogueState ? ` · ${catalogueState}` : ''}`;
  }

  function renderReplicas() {
    const query = normalizeReplica(replicaSearch.value);
    const filter = rewardFilter.value;
    currencyFilter.hidden = filter !== 'currency';
    discardFirst.checked = replicaSelection.discardFirst;
    const rows = document.createDocumentFragment();
    const order = orderedReplicaKeys().filter(key => replicaCatalogue.has(key));
    const ranks = new Map(order.filter(key => replicaSelected(key)).map((key, index) => [key, index + 1]));
    const display = filter === 'selected' ? [...ranks.keys()] : [
      ...order.filter(key => rewardGroup(key) !== 'currency'), ...currencyDisplay.keys()
    ];
    let lastSection;
    for (const key of display) {
      if (filter && filter !== 'selected' && filter !== rewardGroup(key)) continue;
      const section = filter === 'selected' ? '' : currencyDisplay.get(key) || '';
      if (filter === 'currency' && currencyFilter.value && currencyFilter.value !== section) continue;
      const name = replicaCatalogue.get(key);
      if (!name || (query && !key.includes(query) && !name.toLowerCase().includes(replicaSearch.value.toLowerCase())
          && !section.includes(query))) continue;
      if (section && section !== lastSection) {
        const heading = document.createElement('strong');
        heading.dataset.currencyHeading = '';
        heading.textContent = section;
        rows.append(heading);
        lastSection = section;
      }
      const selected = ranks.has(key);
      const row = document.createElement('div');
      const label = document.createElement('label');
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.value = key;
      input.checked = selected;
      label.append(input, name);
      if (key === 'rare:thiefsTrinket') label.title = '展柜为角色盗贼饰品，伙伴的盗贼工具来自契约掉落';
      if (key === 'rare:tool') label.title = '仅匹配明确标有工具槽的展品。当前原版工具来自契约掉落';
      row.append(label);
      if (selected) {
        const rank = document.createElement('input');
        rank.type = 'number';
        rank.min = '1';
        rank.value = ranks.get(key);
        rank.dataset.replicaRank = key;
        rank.setAttribute('aria-label', `${name}领取顺位`);
        row.append(rank);
      }
      rows.append(row);
    }
    replicaList.replaceChildren(rows);
    updateReplicaCount();
  }

  function saveReplicaSelection() {
    if (shownRole) {
      const { exceptions, extras } = replicaSelection;
      localStorage.setItem(settingKey(shownRole, 'replicas'), JSON.stringify({
        ...replicaSelection, exceptions: [...exceptions], extras: [...extras]
      }));
    }
    updateReplicaCount();
  }

  function loadReplicaCatalogue() {
    if (catalogueState === '正在读取图鉴') return catalogueRequest;
    const current = role();
    if (!current.id || !current.token || catalogueState === '图鉴已加载') return;
    catalogueRequest = readReplicaCatalogue(current);
    return catalogueRequest;
  }

  async function readReplicaCatalogue(current) {
    catalogueState = '正在读取图鉴';
    renderReplicas();
    try {
      const data = await retry429({ role: current }, () => request('/api/compendium/uniques', current), replicaStatus);
      if (role().id !== current.id) return;
      if (!Array.isArray(data?.items)) throw new Error('图鉴数据不可用');
      for (const item of data.items) {
        const key = replicaKey(item.name);
        if (item.acquisition === 'replica' && key) replicaCatalogue.set(key, item.name);
      }
      catalogueState = '图鉴已加载';
    } catch {
      if (role().id === current.id) catalogueState = '图鉴读取失败，重新展开可重试';
    } finally {
      if (role().id === current.id) renderReplicas();
    }
  }

  replicaDetails.addEventListener('toggle', () => {
    if (replicaDetails.open) void loadReplicaCatalogue();
  });
  function filterRewards() {
    renderReplicas();
    replicaList.scrollTop = 0;
  }
  replicaSearch.addEventListener('input', filterRewards);
  rewardFilter.addEventListener('change', () => {
    currencyFilter.value = '';
    filterRewards();
  });
  currencyFilter.addEventListener('change', filterRewards);
  discardFirst.addEventListener('change', () => {
    replicaSelection.discardFirst = discardFirst.checked;
    saveReplicaSelection();
  });
  function setRewardSelected(key, checked) {
    if (rewardGroup(key) !== 'replica') {
      if (checked) replicaSelection.extras.add(key);
      else replicaSelection.extras.delete(key);
    } else if (checked === replicaSelection.defaultSelected) replicaSelection.exceptions.delete(key);
    else replicaSelection.exceptions.add(key);
  }
  replicaList.addEventListener('change', event => {
    const input = event.target;
    const key = input.dataset.replicaRank;
    if (key) {
      const order = orderedReplicaKeys();
      const selected = order.filter(candidate => replicaCatalogue.has(candidate) && replicaSelected(candidate));
      const position = input.valueAsNumber;
      if (Number.isSafeInteger(position) && position > 0 && position <= selected.length) {
        const destination = order.indexOf(selected[position - 1]);
        order.splice(order.indexOf(key), 1);
        order.splice(destination, 0, key);
        replicaSelection.order = order;
      }
    } else setRewardSelected(input.value, input.checked);
    saveReplicaSelection();
    renderReplicas();
  });
  function selectAllReplicas(defaultSelected) {
    if (!replicaSearch.value && !rewardFilter.value) {
      replicaSelection.defaultSelected = defaultSelected;
      replicaSelection.exceptions.clear();
      replicaSelection.extras.clear();
    }
    for (const input of replicaList.querySelectorAll('input[type=checkbox]')) setRewardSelected(input.value, defaultSelected);
    saveReplicaSelection();
    renderReplicas();
  }
  panel.querySelector('[data-replica-all]').addEventListener('click', () => selectAllReplicas(true));
  panel.querySelector('[data-replica-none]').addEventListener('click', () => selectAllReplicas(false));

  const earningsCounters = ['contracts', 'wings', 'claims', 'failures', 'goldIn', 'goldOut', 'markersIn', 'markersOut'];
  const emptyEarnings = () => ({
    ...Object.fromEntries(earningsCounters.map(key => [key, 0])),
    currencies: Object.create(null),
    items: Object.create(null)
  });
  const positiveEntries = values => Object.entries(values || {}).filter(([, value]) => amount(value) && value > 0);
  const signed = value => `${value > 0 ? '+' : ''}${format(value)}`;

  function restoreEarnings(saved) {
    const result = emptyEarnings();
    if (!saved) return result;
    for (const key of earningsCounters) if (amount(saved[key])) result[key] = saved[key];
    Object.assign(result.currencies, Object.fromEntries(positiveEntries(saved.currencies)));
    Object.assign(result.items, Object.fromEntries(positiveEntries(saved.items)));
    return result;
  }

  function readEarnings(id) {
    let saved;
    try {
      if (id) saved = JSON.parse(localStorage.getItem(settingKey(id, 'earnings')));
    } catch { /* 无可读取的统计记录。 */ }
    // 保留原累计字段，旧记录没有来源信息，不能重复分摊到契约和蓝图。
    const total = restoreEarnings(saved);
    total.bySource = {
      contract: restoreEarnings(saved?.bySource?.contract),
      blueprint: restoreEarnings(saved?.bySource?.blueprint)
    };
    return total;
  }

  function renderEarnings() {
    if (!earningsDetails.open || earningsDetails.hidden) return;
    const scope = earningsScope.value;
    const stats = scope === 'run' ? latestEarnings : scope === 'total' ? totalEarnings : totalEarnings.bySource[scope];
    const counts = [];
    if (stats && scope !== 'blueprint') counts.push(`完成契约 ${format(stats.contracts)}`);
    if (stats && scope !== 'contract') counts.push(`突袭偏厅 ${format(stats.wings)}`, `领取展品 ${format(stats.claims)}`);
    if (stats?.failures) counts.push(`撤离失败 ${format(stats.failures)}`);
    earningsOverview.textContent = counts.join(' · ') || '暂无本轮收益。';
    if (earningsSaveFailed) earningsOverview.textContent += ' · 浏览器未能保存本次累计';
    earningsBalances.textContent = stats ?
      `金币收入 ${format(stats.goldIn)} · 支出 ${format(stats.goldOut)} · 净额 ${signed(stats.goldIn - stats.goldOut)}　│　印记收入 ${format(stats.markersIn)} · 支出 ${format(stats.markersOut)} · 净额 ${signed(stats.markersIn - stats.markersOut)}` : '';
    const groups = document.createDocumentFragment();
    const itemLabel = scope === 'contract' ? '契约掉落' : scope === 'blueprint' ? '展柜奖励' : '掉落与展品';
    for (const [label, counts] of [['通货', stats?.currencies], [itemLabel, stats?.items]]) {
      const entries = positiveEntries(counts).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-CN'));
      if (!entries.length) continue;
      const group = document.createElement('div');
      const title = document.createElement('strong');
      title.textContent = label;
      const list = document.createElement('ul');
      for (const [key, count] of entries) {
        const item = document.createElement('li');
        const name = label === '通货' ? currencyNames[key] || `通货 #${key}` : key;
        item.textContent = `${name} ×${format(count)}`;
        list.append(item);
      }
      group.append(title, list);
      groups.append(group);
    }
    earningsRows.replaceChildren(groups);
  }

  function recordEarnings(run, view, next, action, data) {
    const { kind, reward } = action;
    const delta = emptyEarnings();
    if (kind === 'buy' || kind === 'refresh') delta.goldOut = action.cost;
    if (kind === 'raid' || kind === 'reveal') delta.markersOut = action.cost;
    if (kind === 'raid' && !action.failed) delta.wings = 1;
    if (action.failed) delta.failures = 1;
    const addItem = name => {
      if (typeof name === 'string' && name.trim()) delta.items[name] = (delta.items[name] || 0) + 1;
    };
    let currencies;
    if (kind === 'run') delta.markersOut = action.contract.markerFee;
    if (kind === 'run' && !action.failed) {
      delta.contracts = 1;
      currencies = data.currencies;
      if (Array.isArray(data.itemsDropped)) (action.equipmentDrops || data.itemsDropped).forEach((drop, index) => {
        if (action.discardedDrops?.has(index) || action.pendingDrops?.has(index) || action.removedGems?.has(index)) return;
        addItem(typeof drop === 'string' ? drop : drop?.name || drop?.baseName);
      });
      for (const map of action.mapDrops || []) {
        if (!action.removedMaps.has(map.id)) addItem(map.displayName || map.baseMap?.name);
      }
      if (data.blueprintDropped) {
        addItem('夺宝蓝图');
        if (run.chain && !run.blueprintTypes.size) run.blueprintCount++;
        else if (run.chain) run.uncheckedBlueprints++;
      }
      addItem(data.uniqueContractDropped);
      addItem(data.gearDropped);
      delta.markersIn = amount(data.markersGained) ? data.markersGained :
        amount(currencies?.[markerId]) ? currencies[markerId] : Math.max(0, next.markers - view.markers + delta.markersOut);
    } else if (kind === 'claim') {
      delta.claims = 1;
      if (reward.kind === 'currency') {
        currencies = positiveEntries(reward.currencies).length ? reward.currencies : data.reward?.currencies;
        if (!positiveEntries(currencies).length) addItem(`${reward.title || '通货展品'}（领取份数）`);
      } else if (!action.discarded && !action.discardPending) {
        const name = replicaCatalogue.get(replicaKey(reward.title || reward.uniqueKey));
        addItem(name || reward.title || reward.uniqueKey || rewardNameFor(reward));
      }
    }
    for (const [id, count] of positiveEntries(currencies)) {
      if (id === goldId) delta.goldIn = count;
      else if (id === markerId) delta.markersIn = Math.max(delta.markersIn, count);
      else if (/^\d+$/.test(id)) delta.currencies[id] = count;
    }
    // 按已确认的动作归账，契约掉落的蓝图也属于契约收益。
    const source = ['raid', 'reveal', 'claim'].includes(kind) ? 'blueprint' : 'contract';
    for (const stats of [run.earnings, totalEarnings, totalEarnings.bySource[source]]) {
      for (const key of earningsCounters) stats[key] += delta[key];
      for (const group of ['currencies', 'items']) {
        for (const [key, count] of Object.entries(delta[group])) stats[group][key] = (stats[group][key] || 0) + count;
      }
    }
    try {
      localStorage.setItem(settingKey(run.role.id, 'earnings'), JSON.stringify(totalEarnings));
      earningsSaveFailed = false;
    } catch {
      earningsSaveFailed = true;
    }
    renderEarnings();
  }

  earningsDetails.addEventListener('toggle', renderEarnings);
  earningsScope.addEventListener('change', renderEarnings);

  function updateSummary(run, view) {
    summary.hidden = false;
    const stock = run.chain ? `${run.blueprintTypes.size ? '匹配' : ''}蓝图 ${run.blueprintCount}${run.blueprint ? ' 张' : '/' + blueprintThreshold} · ` : '';
    const balances = `${stock}金币 ${format(view.gold)} · 盗贼印记 ${format(view.markers)}`;
    summary.textContent = run.blueprint ?
      `${balances} · 已揭露 ${run.revealed} · 已突袭 ${run.raided} · 已领取 ${run.claimed} · 花费 ${format(run.markersSpent)} 印记` :
      `${balances} · 本轮完成 ${run.completed} · 购买 ${run.bought} · 刷新 ${run.refreshed} · 商店花费 ${format(run.goldSpent)} 金币`;
    if (run.earnings?.failures) summary.textContent += ` · 撤离失败 ${run.earnings.failures} 次`;
    if (run.discardLevel) summary.textContent += run.equipmentRules?.length ?
      ` · 装备规则 ${run.equipmentRules.length} 条 · 契约装备已丢弃 ${run.discardedCount} 件 · 命中保留 ${run.keptEquipment} 件 · 未确认或受保护 ${run.unconfirmedCount} 件` :
      ' · 未获取到装备规则，本轮保留全部装备';
    if (run.discardMaps) summary.textContent += run.mapRules?.length ?
      ` · 地图规则 ${run.mapRules.length} 条 · 已丢弃 ${run.discardedMaps} 张 · 命中保留 ${run.keptMaps} 张 · 跳过 ${run.skippedMaps} 张` :
      ' · 未获取到地图规则，本轮保留全部地图';
    if (run.discardGems) summary.textContent += run.gemRules?.length ?
      ` · 技能石规则 ${run.gemRules.length} 条 · 已丢弃 ${run.discardedGems} 颗 · 命中保留 ${run.keptGems} 颗 · 跳过 ${run.skippedGems} 颗` :
      ' · 未获取到技能石规则，本轮保留全部技能石';
    if (run.cleanupIssues) summary.textContent += ` · 清理异常 ${run.cleanupIssues} 次（最近：${run.cleanupHint}）`;
  }

  function canContinue(run) {
    if (run.stopReason) return false;
    if (!sameRole(run.role)) stopRun(run, '角色或登录状态已变更');
    else if (!run.background && !onHeist()) stopRun(run, '已离开夺宝奇兵页面');
    return !run.stopReason;
  }

  function stopRun(run, reason) {
    if (run.stopReason) return;
    run.stopReason = reason;
    run.waitController?.abort();
  }

  function assertRunning(run) {
    if (!canContinue(run)) throw new Error(run.stopReason);
  }

  class RateLimitError extends Error {
    constructor(retryAfter) {
      super('夺宝奇兵请求限流（429）');
      const value = retryAfter?.trim();
      const seconds = value ? Number(value) : NaN;
      this.waitMs = Number.isFinite(seconds) ? Math.ceil(seconds * 1000) : Date.parse(value) - Date.now();
    }
  }

  function delay(ms, signal, battle) {
    if (signal?.aborted) return Promise.resolve();
    return new Promise(resolve => {
      const finish = () => {
        clearTimeout(timer);
        if (battle) battle.wake = null;
        signal?.removeEventListener('abort', finish);
        resolve();
      };
      const timer = setTimeout(finish, ms);
      if (battle) battle.wake = finish;
      signal?.addEventListener('abort', finish, { once: true });
    });
  }

  window.PubSub?.subscribe?.('atlasMapChanged', () => active?.wake?.());

  async function waitForCooldown(run, output) {
    const previous = output.textContent;
    let message;
    try {
      while (cooldownUntil > Date.now()) {
        assertRunning(run);
        const remaining = cooldownUntil - Date.now();
        message = `请求限流（429），剩余 ${Math.ceil(remaining / 1000)} 秒，冷却结束后自动继续`;
        if (output.textContent !== message) output.textContent = message;
        await delay(Math.min(1000, remaining), run.waitController?.signal);
      }
    } finally {
      if (message && output.textContent === message) output.textContent = previous;
    }
  }

  function scheduleCooldown(error, attempt = 0) {
    const fallback = retryDelays[Math.min(attempt, retryDelays.length - 1)];
    const delayMs = error.waitMs > 0 ? error.waitMs + 1000 : fallback;
    cooldownUntil = Math.max(cooldownUntil, Date.now() + delayMs);
  }

  async function retry429(run, operation, output = status, continuous = false) {
    for (let attempt = 0; ; attempt++) {
      const cooling = cooldownUntil > Date.now();
      if (cooling) await waitForCooldown(run, output);
      assertRunning(run);
      try {
        return await operation(cooling || attempt > 0);
      } catch (error) {
        if (!(error instanceof RateLimitError)) throw error;
        scheduleCooldown(error, attempt);
        assertRunning(run);
        if (!continuous && attempt === retryDelays.length) throw new Error('夺宝奇兵请求限流（429），已达到重试上限');
      }
    }
  }

  async function request(path, current, body) {
    const write = body !== undefined;
    const response = await fetch(path, {
      method: write ? 'POST' : 'GET',
      headers: {
        Authorization: `Bearer ${current.token}`,
        CharacterId: current.id,
        ...(write && { 'Content-Type': 'application/json' })
      },
      body: write ? JSON.stringify(body) : undefined,
      cache: 'no-store',
      signal: AbortSignal.timeout(write ? 25000 : 12000)
    });
    if (response.status === 429) throw new RateLimitError(response.headers.get('Retry-After'));
    const payload = await response.json().catch(() => null);
    if (!response.ok || payload?.success !== true) {
      const error = new Error(payload?.message || `夺宝奇兵请求失败（HTTP ${response.status}）`);
      error.httpStatus = response.status;
      throw error;
    }
    return payload.data;
  }

  // 自动契约与蓝图的只读状态可在断线后重取，不重放结果未知的写入。
  async function readRunState(run) {
    for (let attempt = 0; ; attempt++) {
      assertRunning(run);
      try {
        return validateView(await request('/api/heist', run.role));
      } catch (error) {
        if (!(error instanceof TypeError || error.name === 'TimeoutError' || error.httpStatus === 408 ||
              error.httpStatus >= 500)) throw error;
        const ms = retryDelays[Math.min(attempt, retryDelays.length - 1)];
        status.textContent = `暂时无法读取夺宝状态，${ms / 1000} 秒后自动重试`;
        await delay(ms, run.waitController?.signal);
      }
    }
  }

  // 清理是附加操作，失败时仅跳过当前批次。登录失效和手动停止仍立即生效。
  async function tryCleanup(run, operation, hint) {
    try {
      return await operation();
    } catch (error) {
      assertRunning(run);
      if (error instanceof RateLimitError || error.httpStatus === 401 || error.httpStatus === 403) throw error;
      run.cleanupIssues++;
      run.cleanupHint = hint();
      return null;
    }
  }

  function validateView(view) {
    if (!amount(view?.gold) || !amount(view.markers) || !amount(view.completedContracts) ||
        !amount(view.whakanoRefreshGold) || view.whakanoRefreshGold === 0 ||
        !Array.isArray(view.contracts) || !Array.isArray(view.whakanoStock) || !Array.isArray(view.rogues)) {
      throw new Error('游戏返回的契约状态不完整');
    }
    return view;
  }

  function gearWeights(id) {
    let saved;
    try { saved = JSON.parse(localStorage.getItem(settingKey(id, 'gear-weights'))); } catch { /* 用默认权重。 */ }
    return Object.fromEntries(gearAffixes.map(([field, , defaultValue]) => {
      const value = saved?.[field];
      return [field, Number.isFinite(value) && value >= 0 ? value : defaultValue];
    }));
  }

  function saveGearWeights(id) {
    const weights = Object.fromEntries(gearInputs.map(input => [input.dataset.affix, input.valueAsNumber]));
    if (Object.values(weights).some(value => !Number.isFinite(value) || value < 0)) return null;
    localStorage.setItem(settingKey(id, 'gear-weights'), JSON.stringify(weights));
    return weights;
  }

  function compareSkills(left, right) {
    for (let index = 0; index < Math.max(left.length, right.length); index++) {
      const difference = (right[index] ?? 0) - (left[index] ?? 0);
      if (difference) return difference;
    }
    return 0;
  }

  function validateGearView(view) {
    if (!Array.isArray(view?.gearStash) || !Array.isArray(view.rogues) ||
        view.rogues.some(rogue => !rogue.id || !Array.isArray(rogue.jobs))) {
      throw new Error('游戏返回的盗贼装备状态不完整');
    }
    return view;
  }

  function countEquipped(view) {
    return view.rogues.reduce((total, rogue) =>
      total + gearSlots.filter(([slot]) => rogue.gear?.[slot]).length, 0);
  }

  function planGear(view, weights) {
    const score = item => gearAffixes.reduce((total, [field]) => total + (item[field] ?? 0) * weights[field], 0);
    const ranked = view.rogues.map(rogue => ({
      rogue, levels: rogue.jobs.map(job => job.level).filter(amount).sort((a, b) => b - a)
    })).sort((a, b) => compareSkills(a.levels, b.levels));
    const ids = new Set();
    return gearSlots.map(([slot]) => {
      const inSlot = ranked.map(({ rogue }) => rogue.gear?.[slot]).filter(Boolean);
      const stored = view.gearStash.filter(item => item.slot === slot);
      const candidates = [...inSlot, ...stored].map(item => {
        const points = score(item);
        if (!item.id || ids.has(item.id) || !Number.isFinite(points)) throw new Error('装备编号或评分不完整');
        ids.add(item.id);
        return { id: item.id, points };
      }).sort((a, b) => b.points - a.points);
      // 必须靠储藏室装备执行换装。没有同槽备件时，现有装备只能留在原位。
      if (!stored.length) return { slot, targets: [], noSpare: candidates.some((item, index) => item.id !== inSlot[index]?.id) };
      let canFill = stored.length;
      const targets = [];
      for (const { rogue } of ranked) {
        if (!rogue.gear?.[slot]) {
          if (!canFill) continue;
          canFill--;
        }
        targets.push({ rogueId: rogue.id, gearId: candidates[targets.length].id });
      }
      return { slot, targets };
    });
  }

  function nextGearAction(view, plans) {
    const rogues = new Map(view.rogues.map(rogue => [rogue.id, rogue]));
    let directSwap;
    let releaseGear;
    for (const { slot, targets } of plans) {
      const stored = view.gearStash.filter(item => item.slot === slot);
      const stock = new Map(stored.map(item => [item.id, item]));
      const pending = targets.map(target => {
        const rogue = rogues.get(target.rogueId);
        if (!rogue) throw new Error('盗贼名单已变化');
        return { rogue, old: rogue.gear?.[slot], wanted: target.gearId };
      }).filter(target => target.old?.id !== target.wanted);
      if (!pending.length) continue;
      const occupied = pending.filter(target => target.old);
      const fill = pending.find(target => !target.old && stock.has(target.wanted));
      // 留住最后一件备件，先拆开已装备件间的循环，再填最后一个空位。
      if (fill && (!occupied.length || stored.length > 1)) return { ...fill, slot, item: stock.get(fill.wanted) };
      const direct = occupied.find(target => stock.has(target.wanted));
      if (direct && !directSwap) directSwap = { ...direct, slot, item: stock.get(direct.wanted) };
      if (!direct && !releaseGear && occupied.length && stored.length) {
        const holder = pending.find(target => target.old?.id === occupied[0].wanted);
        if (holder) releaseGear = { ...holder, slot, item: stored[0] };
      }
    }
    return directSwap || releaseGear;
  }

  async function equipGear(run) {
    if (!canContinue(run)) return run.stopReason;
    let view = validateGearView(await retry429(run, () => request('/api/heist', run.role)));
    const plans = planGear(view, run.weights);
    const maxActions = 2 * plans.reduce((count, plan) => count + plan.targets.length, 0);
    const initial = countEquipped(view);
    let operations = 0;
    while (true) {
      const filled = countEquipped(view);
      const total = view.rogues.length * gearSlots.length;
      run.lastResult = `已装备 ${filled}/${total} 槽，本轮填补 ${Math.max(0, filled - initial)} 个空位，完成 ${operations} 次装备`;
      if (!canContinue(run)) return run.stopReason;
      const next = await retry429(run, async retry => {
        if (retry) {
          view = validateGearView(await request('/api/heist', run.role));
          assertRunning(run);
        }
        const action = nextGearAction(view, plans);
        if (!action) return null;
        if (operations >= maxActions) throw new Error('装备状态未能收敛，请刷新后重试');
        return equipItem(run, action);
      });
      if (!next) {
        if (!canContinue(run)) return run.stopReason;
        const pending = plans.some(({ slot, targets }) => targets.some(({ rogueId, gearId }) =>
          view.rogues.find(rogue => rogue.id === rogueId)?.gear?.[slot]?.id !== gearId));
        if (pending || plans.some(plan => plan.noSpare)) return '部分同槽装备缺少可周转的备件';
        if (countEquipped(view) < total) return '可分配装备已用完，剩余空位缺同槽装备';
        return operations ? '分配完成' : '现有装备已无需调整';
      }
      view = next;
      operations++;
    }
  }

  async function equipItem(run, { rogue, slot, old, item }) {
    const slotName = gearSlots.find(([key]) => key === slot)[1];
    status.textContent = `正在装备 ${item.name || slotName} → ${rogue.name}（${slotName}）`;
    run.touched = true;
    const data = await request('/api/heist/rogue/equip', run.role, { rogueId: rogue.id, gearId: item.id });
    if (!sameRole(run.role)) return null;
    const next = validateGearView(data?.view ?? data);
    if (next.rogues.find(member => member.id === rogue.id)?.gear?.[slot]?.id !== item.id ||
        next.gearStash.some(member => member.id === item.id) ||
        (old && !next.gearStash.some(member => member.id === old.id))) {
      throw new Error('游戏未确认新装备已穿上、旧装备已回到储藏室');
    }
    return next;
  }

  function qualifiedRogue(contract, rogues) {
    if (!contract?.id || !contract.job || !amount(contract.requiredLevel) || !amount(contract.markerFee)) return null;
    let best = null;
    let bestCap = -1;
    let bestLevel = -1;
    for (const rogue of rogues) {
      if (!rogue?.id || !Array.isArray(rogue.jobs)) continue;
      const skill = rogue.jobs.find(entry => entry?.job === contract.job);
      if (!amount(skill?.level) || skill.level < contract.requiredLevel) continue;
      // 只比较本契约的技能。已满级或没有上限信息时仍可作为出击备选。
      const cap = amount(skill.maxLevel) && skill.maxLevel > skill.level ? skill.maxLevel : 0;
      if (cap > bestCap || (cap === bestCap && skill.level > bestLevel)) {
        best = rogue;
        bestCap = cap;
        bestLevel = skill.level;
      }
    }
    return best;
  }

  function selectAction(view, run) {
    // 允许一笔购买刚好降到下限，并完成这笔购买对应的契约。
    if (view.gold < run.goldFloor) return '金币余额低于下限';
    const atFloor = view.gold === run.goldFloor;
    const eligible = view.contracts.filter(contract => matchesContract(contract, run.contractTypes));
    const purchased = run.purchasedId && eligible.find(contract => contract.id === run.purchasedId);
    if (purchased && view.markers >= purchased.markerFee) {
      const rogue = qualifiedRogue(purchased, view.rogues);
      if (rogue) return { kind: 'run', contract: purchased, rogue };
    }
    if (atFloor) return '已达到金币下限';
    for (const contract of eligible) {
      const rogue = qualifiedRogue(contract, view.rogues);
      if (rogue && view.markers >= contract.markerFee) return { kind: 'run', contract, rogue };
    }
    if (view.contracts.length >= capacity) return '契约库存已满，当前没有可出击的契约';

    const budget = view.gold - run.goldFloor;
    let bestOffer;
    const offers = view.whakanoStock.filter(offer => matchesContract(offer.contract, run.contractTypes));
    for (const offer of offers) {
      if (!offer.id || !amount(offer.goldPrice) || offer.goldPrice === 0 || offer.goldPrice > budget) continue;
      if (qualifiedRogue(offer.contract, view.rogues) && view.markers >= offer.contract.markerFee &&
          (!bestOffer || offer.goldPrice < bestOffer.goldPrice)) bestOffer = offer;
    }
    if (bestOffer) return { kind: 'buy', offer: bestOffer, cost: bestOffer.goldPrice };

    const fees = [...eligible, ...offers.map(offer => offer.contract)]
      .map(contract => contract?.markerFee).filter(amount);
    const minFee = Math.min(...fees);
    if (view.markers === 0 || (fees.length > 0 && view.markers < minFee)) {
      return `盗贼印记不足（当前 ${format(view.markers)}${fees.length ? `，可见契约最低需要 ${format(minFee)}` : ''}）`;
    }
    if (view.rogues.every(rogue => !rogue.jobs?.length)) return '当前没有可用的盗贼伙伴';
    if (budget <= view.whakanoRefreshGold) {
      return `金币下限限制了继续刷新或购买（当前 ${format(view.gold)}，下限 ${format(run.goldFloor)}）`;
    }
    return { kind: 'refresh', cost: view.whakanoRefreshGold };
  }

  function pendingBlueprints(view, types) {
    if (!Array.isArray(view.blueprints) || !Object.hasOwn(view, 'activeCurio')) {
      throw new Error('游戏返回的蓝图状态不完整');
    }
    return view.blueprints.filter(blueprint => blueprint.id && amount(blueprint.completedWings) &&
      amount(blueprint.revealedWings) && amount(blueprint.totalWings) && blueprint.completedWings < blueprint.totalWings &&
      matchesBlueprint(blueprint, types));
  }

  function rewardNameFor(option) {
    return option.title || option.uniqueKey || replicaCatalogue.get(rewardKeys(option)[0]) || '展品';
  }

  const isCurioUnique = option => option?.kind === 'replicaUnique' || option?.kind === 'replicaMap';

  // 只用可核对的目录项参与顺位比较。
  function rewardKeys(option) {
    const { kind, title, uniqueKey, baseId, currencies } = option;
    if (isCurioUnique(option)) {
      const key = [uniqueKey, title].map(replicaKey).find(candidate => candidate &&
        replicaCatalogue.has(candidate) && defaultMapRanks.has(candidate) === (kind === 'replicaMap'));
      return key ? [key] : [];
    }
    if (kind === 'currency') {
      const entries = Object.entries(currencies || {});
      if (!entries.length || !entries.every(([id, n]) => Object.hasOwn(currencyNames, id) && amount(n) && n > 0)) return [];
      return [...entries.map(([id]) => 'currency:' + id), 'currency:any'];
    }
    if (kind === 'experimentedBase') {
      const name = title?.replace(/\s*[（(]实验基底[）)]\s*$/, '').trim() || option.baseName;
      if (Object.hasOwn(experimentalBases, baseId)) {
        return !name || name === experimentalBases[baseId] ? ['base:' + baseId] : [];
      }
      // 仅完整名称相同时参与优先选择，不用名称代替丢弃时的实物编号核对。
      if (!experimentalNames.has(name) || (option.baseName && option.baseName !== name)) return [];
      return ['base:name:' + name];
    }
    if (Object.hasOwn(rareKinds, kind)) return ['rare:' + kind];
    return [];
  }

  function chooseCurio(options, selection) {
    if (!Array.isArray(options) || !options.length || options.some(item => !amount(item?.index)) ||
        new Set(options.map(item => item.index)).size !== options.length) {
      return '展柜选项不完整或编号异常，请手动选择展品';
    }
    const compare = compareReplicaKeys(selection.order);
    let bestKey, reward, unlistedUnique;
    const unknown = new Set();
    for (const option of options) {
      const keys = rewardKeys(option);
      if (!keys.length && isCurioUnique(option)) {
        // 展柜与图鉴的掉落分类可能不同。未收录暗金不进入丢弃分支。
        unlistedUnique ??= option;
        if (catalogueState !== '图鉴已加载') {
          const key = replicaKey(option.title || option.uniqueKey);
          if (selection.exceptions.has(key) || selection.order.includes(key)) keys.push(key);
        }
      } else if (!keys.length) {
        if (option.kind === 'experimentedBase' || option.kind === 'currency') continue;
        unknown.add(rewardNameFor(option));
        // 伙伴工具只接受明确的工具槽。未验证的展柜类型不可触发丢弃。
        if (option.gear?.slot === 'tool' || option.slot === 'tool') keys.push('rare:tool');
      }
      for (const key of keys) {
        if (replicaSelected(key, selection) && (!reward || compare(key, bestKey) < 0)) {
          reward = option;
          bestKey = key;
        }
      }
    }
    if (reward) return { kind: 'claim', reward };
    if (unlistedUnique) return { kind: 'claim', reward: unlistedUnique, unlisted: true };
    const currency = options.find(option => option.kind === 'currency');
    if (currency) return { kind: 'claim', reward: currency };
    if (unknown.size) return `本柜未收录「${[...unknown].join('」、「')}」，已暂停，未领取任何展品，请手动选择`;
    if (!selection.discardFirst) return '展柜未命中已选顺位，请手动选择展品';
    if (options.length !== 5) return '未能确认全部五件展品，请手动选择';
    const discard = options.find(isCurioUnique) ??
      options.find(option => option.kind === 'experimentedBase' || Object.hasOwn(rareKinds, option.kind));
    if (!discard) return '没有可丢弃的暗金或黄装，请手动选择展品';
    return { kind: 'claim', reward: discard, discard: true };
  }

  function selectBlueprintAction(view, run, blueprints) {
    if (view.activeCurio) {
      // 新柜可能来自突袭，也可能来自限流后的状态重读。
      run.lastResult = '';
      return chooseCurio(view.activeCurio.options, run.replicaSelection);
    }

    if (!blueprints.length) return run.blueprintTypes.size && pendingBlueprints(view).length ?
      '没有符合所选奖励类型的蓝图，其他蓝图已保留' : '所有蓝图偏厅均已完成';
    const budget = view.markers - run.markerFloor;
    if (budget < wingCost) return `印记下限限制了继续突袭（当前 ${format(view.markers)}，下限 ${format(run.markerFloor)}）`;
    const ready = blueprints.find(blueprint => blueprint.completedWings < blueprint.revealedWings);
    if (ready) return { kind: 'raid', blueprint: ready, cost: wingCost };

    const revealer = revealers.find(([id]) => view[`${id}Reveals`] > 0);
    if (!revealer) return '揭露次数已用完';
    const [id, name, discount] = revealer;
    let plan;
    for (const blueprint of blueprints) {
      if (blueprint.revealedWings >= blueprint.totalWings || !amount(blueprint.revealMarkerCost)) continue;
      const cost = Math.round(blueprint.revealMarkerCost * discount);
      if (cost + wingCost <= budget && (!plan || cost < plan.cost)) {
        plan = { kind: 'reveal', blueprint, revealer: id, revealerName: name, cost };
      }
    }
    return plan || `印记下限限制了继续揭露和突袭（当前 ${format(view.markers)}，下限 ${format(run.markerFloor)}）`;
  }

  // 普通背包每页 30 件。用领取前后的总数、物品编号和原有记录核对新增物品，不按位置丢弃。
  async function equipmentSnapshot(run, rareOnly = false, expected = 0) {
    const items = [];
    let total;
    for (let page = 1; ; page++) {
      assertRunning(run);
      const result = await request(`/api/character/backpack/${page}?storage=false&pageSize=30` + (rareOnly ? '&rarity=3' : ''), run.role);
      total ??= result?.total;
      if (!amount(total) || total !== result?.total || !Array.isArray(result.items) ||
          result.items.length !== Math.min(30, total - items.length)) return null;
      items.push(...result.items);
      // 大批掉落跨页时多读到一件旧物，便于核对新旧记录的交界。
      if (items.length === total || items.length > expected) break;
    }
    if (items.some(item => !item?.id) || new Set(items.map(item => item.id)).size !== items.length) return null;
    return { items, total };
  }

  function inventoryGains(before, after, count) {
    if (!before || !after || after.total !== before.total + count) return null;
    const previous = new Set(before.items.map(item => item.id));
    const added = after.items.filter(item => !previous.has(item.id));
    if (added.length !== count) return null;
    if (after.items.length < after.total) {
      // 满页时必须还能对上原来那一段记录，防止翻页、排序变化把旧物当成掉落。
      const retained = after.items.filter(item => previous.has(item.id));
      if (!retained.length || retained.some((item, i) => item.id !== before.items[i].id)) return null;
    }
    return added;
  }

  function protectedItem(item) {
    return item.locked || item.isLocked || item.favorite || item.isFavorite || item.equipped || item.storage ||
      item.queued || item.isQueued || Object.keys(item.passivePageBindings || {}).length > 0;
  }

  // 原版三类规则相互独立。整轮只读取一次，不跨角色或下次运行复用。
  async function readContractRules(run) {
    if (cooldownUntil > Date.now()) await waitForCooldown(run, status);
    assertRunning(run);
    try {
      const rules = await request('/api/user/equipment-filter', run.role);
      if (!Array.isArray(rules) || rules.some(rule => !rule || typeof rule !== 'object' || Array.isArray(rule))) return;
      if (run.discardMaps) run.mapRules = rules.filter(rule => rule.atlasMap != null).map(rule => rule.atlasMap);
      if (run.discardGems) run.gemRules = rules.filter(rule => rule.skillStone != null).map(rule => rule.skillStone);
      if (run.discardLevel) run.equipmentRules = rules.filter(rule => rule.atlasMap == null && rule.skillStone == null);
    } catch (error) {
      if (error.httpStatus === 401 || error.httpStatus === 403) throw error;
      if (error instanceof RateLimitError) scheduleCooldown(error);
      // 本轮没有规则时只跑契约，不清理。
    }
  }

  // 只在明确不符合时排除一条保留规则。无法解析的条件不能作为丢弃依据。
  function meetsValue(actual, expected, comparison) {
    if (expected == null || !Number.isFinite(expected) || !Number.isFinite(actual)) return true;
    switch (comparison ?? 'atLeast') {
      case 'atLeast': return actual >= expected;
      case 'atMost': return actual <= expected;
      case 'exact': return actual === expected;
      default: return true;
    }
  }

  function meetsMagics(item, conditions) {
    if (!Array.isArray(conditions) || !conditions.length) return true;
    return conditions.every(condition => {
      if (!condition?.type || !Array.isArray(condition.values)) return true;
      const affixes = Array.isArray(item.affixes) ? item.affixes : [];
      let sources;
      if (condition.source === 'enchantment') {
        sources = affixes.filter(affix => affix.type === 16).map(affix => affix.magics);
      } else if (condition.source == null || condition.source === 'merged') {
        sources = [item.fixedMagics, item.magics, ...affixes.map(affix => affix.magics), item.corruptedMagics];
      } else return true;
      const values = sources.map(source => source?.[condition.type]).filter(value => value != null);
      if (!values.length) return false;
      if (values.some(value => !Array.isArray(value))) return true;
      return condition.values.every((expected, i) => meetsValue(
        values.reduce((sum, value) => sum + (value[i] ?? 0), 0), expected, condition.comparison));
    });
  }

  function keepEquipment(item, rules) {
    return rules.some(rule => {
      if (rule.rarity != null && item.rarity != null && Number(rule.rarity) !== item.rarity) return false;
      if (rule.equipmentName && (item.name || item.baseName) &&
          ![item.name, item.baseName].some(name => name?.includes(rule.equipmentName))) return false;
      if (rule.equipmentType && item.equipmentType) {
        try {
          if (!(BigInt(rule.equipmentType) & BigInt(item.equipmentType))) return false;
        } catch { return true; }
      }
      if (!meetsValue(item.itemLevel, rule.minItemLevel, rule.itemLevelComparison) ||
          !meetsValue(item.requirements?.level, rule.minEquipmentRequireLevel, rule.requiredLevelComparison) ||
          !meetsValue(item.quality ?? 0, rule.minQuality, rule.qualityComparison)) return false;
      if (rule.isFractured != null && rule.isFractured !== Boolean(item.isFractured ||
          item.affixes?.some(affix => affix.isFractured || affix.fractured))) return false;
      const groups = item.socketConfiguration?.groups;
      if (Array.isArray(groups)) {
        const counts = groups.map(group => (group.sockets ?? group).length);
        if (!meetsValue(counts.reduce((sum, count) => sum + count, 0), rule.sockets, rule.socketsComparison) ||
            !meetsValue(Math.max(0, ...counts), rule.minLinkedSockets, rule.linksComparison)) return false;
      }
      for (const [key, type] of [['prefixTier', 1], ['suffixTier', 2]]) {
        if (rule[key] != null && Array.isArray(item.affixes) && !item.affixes.some(affix =>
          affix.type === type && meetsValue(affix.tier, rule[key], rule[key + 'Comparison'] ?? 'exact'))) return false;
      }
      return !Array.isArray(item.affixes) || meetsMagics(item, rule.magics);
    });
  }

  function ordinaryContractMap(map) {
    const base = map.baseMap?.id;
    if (map.mapKind !== 'regular' || !base || base === 'vaal_temple_map' || map.uniqueMapId ||
        ![1, 2, 3].includes(map.rarity) || !amount(map.tier) || map.tier < 1 || map.tier > 16 ||
        !amount(map.itemLevel) || !map.itemLevel || protectedItem(map)) return false;
    // 守卫、征服者和始源者影响图也可能标为 regular。
    return !Object.keys(map.fixedMagics || {}).length && !Object.keys(map.corruptedMagics || {}).length &&
      !['19658', '19659', '19665'].some(id => Object.hasOwn(map.magics || {}, id)) &&
      !map.originatorInfluenced && !map.deliriumPercent && !map.deliriumOrbs?.length && !map.hasEnchantment;
  }

  function keepContractMap(map, rules) {
    return rules.some(rule => {
      if (rule?.categories?.length && !rule.categories.includes('regular')) return false;
      if (rule?.name && ![map.displayName, map.baseMap.name, map.searchContent].some(name => name?.includes(rule.name))) return false;
      if (rule?.rarity != null && Number(rule.rarity) !== map.rarity) return false;
      if (rule?.corrupted != null && rule.corrupted !== Boolean(map.corrupted)) return false;
      if (rule?.eightMod != null && map.eightMod != null && rule.eightMod !== map.eightMod) return false;
      if (rule?.originatorInfluenced === true || rule?.hasEnchantment === true) return false;
      return meetsValue(map.tier, rule?.tier, rule?.tierComparison) &&
        meetsValue(map.itemLevel, rule?.itemLevel, rule?.itemLevelComparison) &&
        meetsValue(map.quality ?? 0, rule?.quality, rule?.qualityComparison) &&
        meetsValue(map.deliriumPercent ?? 0, rule?.deliriumPercent, rule?.deliriumComparison) &&
        meetsMagics(map, rule?.magics);
    });
  }

  async function mapAvailable(run, id) {
    assertRunning(run);
    const session = await request('/api/atlas/session', run.role);
    const otherMap = entry => {
      const mapId = entry?.map?.id ?? entry?.mapId ?? entry?.id;
      return mapId != null && String(mapId) !== String(id);
    };
    return Array.isArray(session?.queue) && (!session.active || otherMap(session.active)) &&
      session.queue.every(otherMap);
  }

  // 地图背包按阶级等条件排序，新增图可能在后面的页，不能用首页位置认领。
  const contractMaps = run => pagedInventory(run, 'maps', 'pageSize=100');

  function mapDropMatches(drop, map) {
    const id = drop?.mapId ?? drop?.id;
    if (id != null) return id === map.id;
    const name = typeof drop === 'string' ? drop : drop?.displayName || drop?.name;
    return Boolean(name) && (name === map.displayName || name === map.baseMap?.name) &&
      (drop?.tier == null || drop.tier === map.tier) && (drop?.itemLevel == null || drop.itemLevel === map.itemLevel);
  }

  async function discardContractMaps(run, action, before, data) {
    const after = await retry429(run, () => contractMaps(run));
    if (!after) throw new Error('地图清单不完整');
    const count = after.total - before.total;
    if (count <= 0) return;
    const added = inventoryGains(before, after, count);
    if (!added) {
      run.skippedMaps += count;
      return;
    }
    const drops = Array.isArray(data.itemsDropped) ? [...data.itemsDropped] : [];
    const maps = Array.isArray(data.mapsDropped) ? [...data.mapsDropped] : [];
    // 同名图的新增数量与结算不一致时，无法判断具体来源，整组保留。
    const confirmed = added.filter(map => {
      const match = drop => mapDropMatches(drop, map);
      const receipts = (maps.some(match) ? maps : drops).filter(match);
      if (!receipts.length) return false;
      const sameName = added.filter(other => receipts.some(drop => mapDropMatches(drop, other)));
      return receipts.length === sameName.length && sameName.every(other => receipts.every(drop => mapDropMatches(drop, other)));
    });
    run.skippedMaps += added.length - confirmed.length;
    for (const map of confirmed) {
      const i = drops.findIndex(drop => mapDropMatches(drop, map));
      if (i >= 0) drops.splice(i, 1);
    }
    action.equipmentDrops = drops;
    action.mapDrops = confirmed;
    action.removedMaps = new Set();
    for (const map of confirmed) {
      if (!ordinaryContractMap(map)) {
        run.skippedMaps++;
        continue;
      }
      if (keepContractMap(map, run.mapRules)) {
        run.keptMaps++;
        continue;
      }
      const sent = await retry429(run, async retry => {
        if (retry) {
          const latest = (await contractMaps(run))?.items.find(item => item.id === map.id);
          if (!latest || JSON.stringify(latest) !== JSON.stringify(map)) return false;
        }
        if (!await mapAvailable(run, map.id)) return false;
        assertRunning(run);
        status.textContent = `正在丢弃未命中保留规则的契约地图「${map.displayName}」…`;
        action.removedMaps.add(map.id);
        try {
          await request('/api/atlas/destroy', run.role, { mapId: map.id });
        } catch (error) {
          if (error instanceof RateLimitError) action.removedMaps.delete(map.id);
          throw error;
        }
        return true;
      });
      if (!sent) run.skippedMaps++;
    }
    if (!action.removedMaps.size) return;
    const latest = await retry429(run, () => contractMaps(run));
    if (!latest || latest.items.some(item => action.removedMaps.has(item.id))) throw new Error('契约地图丢弃结果待核对');
    run.discardedMaps += action.removedMaps.size;
    window.PubSub?.publish?.('atlasMapChanged');
  }

  // 附魔黄装的展柜标题是类别名，不能拿它当背包装备名搜索。
  async function curioInventory(run, reward) {
    const map = reward.kind === 'replicaMap';
    const replica = map || reward.kind === 'replicaUnique';
    if (!map && (!amount(reward.itemLevel) || !reward.itemLevel)) return null;
    if (Object.hasOwn(rareKinds, reward.kind)) return equipmentSnapshot(run, true);
    const keyword = replica ? reward.title || reward.uniqueKey :
      experimentalBases[reward.baseId] || reward.baseName || reward.title?.split(/[（(]/)[0]?.trim();
    if (!keyword) return null;
    return pagedInventory(run, map ? 'maps' : 'backpack', new URLSearchParams({ keyword, rarity: replica ? '4' : '3', pageSize: '100' }));
  }

  async function pagedInventory(run, kind, params) {
    const map = kind === 'maps';
    const records = new Map();
    let total;
    for (let page = 1; ; page++) {
      assertRunning(run);
      const path = map ? `/api/atlas/backpack?page=${page}&${params}` :
        `/api/character/${kind}/${page}?${kind === 'backpack' ? 'storage=false&' : ''}${params}`;
      const result = await request(path, run.role);
      const items = map ? result?.maps : result?.items;
      total ??= result?.total;
      if (!Array.isArray(items) || !amount(total) || total !== result.total) return null;
      for (const item of items) {
        if (!item?.id || records.has(item.id)) return null;
        records.set(item.id, item);
      }
      if (records.size === total) return { total, items: [...records.values()] };
      if (!items.length || records.size > total) return null;
    }
  }

  function matchesClaimedItem(item, reward) {
    if (reward.kind === 'replicaMap') {
      return item.rarity === 4 && item.displayName === reward.title;
    }
    if (item.itemLevel !== reward.itemLevel) return false;
    if (reward.kind === 'replicaUnique') {
      return item.rarity === 4 && item.name === reward.title && (!reward.uniqueKey || reward.uniqueKey === item.uniqueKey);
    }
    if (item.rarity !== 3 || (reward.baseId && item.baseId !== reward.baseId)) return false;
    if (reward.kind === 'thiefsTrinket') return item.baseId === 'trinket_thiefs';
    if (reward.kind === 'enchantedWeapon' || reward.kind === 'enchantedArmour') {
      const type = Number(item.equipmentType);
      if (!Number.isInteger(Math.log2(type)) || !Array.isArray(item.affixes) || !item.affixes.some(affix => affix?.type === 16)) return false;
      return reward.kind === 'enchantedWeapon' ? type >= 1 && type <= 2 ** 14 : type >= 2 ** 27 && type <= 2 ** 33;
    }
    return reward.kind === 'experimentedBase' && (Boolean(reward.baseId) ||
      item.baseName === (reward.baseName || reward.title?.split(/[（(]/)[0]?.trim()));
  }

  async function discardClaim(run, action, before, data) {
    if (!before) return false;
    const { reward } = action;
    const map = reward.kind === 'replicaMap';
    let targetId = map ? data.mapId ?? data.reward?.mapId ?? data.map?.id ?? data.reward?.map?.id :
      data.equipmentId ?? data.reward?.equipmentId ?? data.equipment?.id ?? data.reward?.equipment?.id;
    // 一旦确定目标，429 重试只能核对同一编号，不重新领取或改丢另一件。
    const discarded = await retry429(run, async () => {
      const after = await curioInventory(run, reward);
      const item = inventoryGains(before, after, 1)?.[0];
      if (!item || !matchesClaimedItem(item, reward) ||
          (targetId != null && item.id !== targetId)) return false;
      if (protectedItem(item)) return false;
      targetId = item.id;
      if (map && !await mapAvailable(run, item.id)) return false;
      assertRunning(run);
      action.discardPending = true;
      try {
        await request(map ? '/api/atlas/destroy' : '/api/equipment/destroy', run.role,
          map ? { mapId: item.id } : { equipmentId: item.id });
      } catch (error) {
        if (error instanceof RateLimitError) action.discardPending = false;
        throw error;
      }
      return true;
    });
    if (!discarded) return false;
    const latest = await retry429(run, () => curioInventory(run, reward));
    if (!latest || latest.items.some(item => item.id === targetId)) throw new Error('展品丢弃结果待核对');
    action.discardPending = false;
    window.PubSub?.publish?.(map ? 'atlasMapChanged' : 'backpackChanged');
    return true;
  }

  // 出击只开场。等同一 runId 撤离，避免把上一场的摘要或中途的库存变化当成本场结算。
  async function fight(run, view, action, path, body) {
    const raid = action.kind === 'raid';
    const read = () => retry429(run, () => readRunState(run), status, true);
    let response;
    try {
      response = action.existing ? view : await request('/api/heist' + path, run.role, body);
    } catch (error) {
      if (!(error instanceof TypeError || error.name === 'TimeoutError' || error.httpStatus >= 500)) throw error;
      // 出击回包丢失只查状态，不重复付费出击。
      response = await read();
      if (!response.activeRun && !response.lastRun?.runId) throw error;
    }
    assertRunning(run);
    let state = validateView(response?.view ?? response);
    // 兼容旧版直接结算的回包。
    if (!state.activeRun && !Object.hasOwn(state, 'lastRun') && !Object.hasOwn(view, 'activeRun')) return response;
    const battle = state.activeRun || state.lastRun;
    const id = battle?.runId;
    if (!id || id === view.lastRun?.runId || Boolean(battle.blueprint) !== raid ||
        (raid && battle.blueprintId && battle.blueprintId !== action.blueprint.id) ||
        (!raid && battle.contractId && battle.contractId !== action.contract.id)) {
      throw new Error('无法确认本次夺宝行动，请核对战斗状态');
    }
    const label = [battle.name || (raid ? '蓝图' : '契约'), battle.wingIndex && `第 ${battle.wingIndex} 偏厅`,
      battle.rogueName].filter(Boolean).join(' · ');
    const started = Date.now();
    let resumed = false, shown = false;
    window.PubSub?.publish?.('atlasMapChanged');
    while (state.activeRun) {
      assertRunning(run);
      const current = state.activeRun;
      if (current.runId !== id) throw new Error('当前夺宝行动已变化');
      updateSummary(run, state);
      const op = current.escaped ? 'claim' : current.canResume ? 'resume' : null;
      if (!op) {
        resumed = false;
        // 让原版显示「查看战斗」，不把正在浏览其他页面的用户强制切回战斗页。
        if (!shown) {
          const page = heistPage();
          if (page && !page.querySelector('.heist-run[aria-label]')) page.querySelector(':scope > header button')?.click();
          shown = true;
        }
        status.textContent = `战斗中 · ${label} · ${Math.floor((Date.now() - started) / 1000)} 秒`;
        await delay(1500, run.waitController.signal, run);
        state = await read();
        continue;
      }
      if (op === 'resume' && resumed) throw new Error('重新出击后仍处于中断状态，请检查战斗');
      status.textContent = `${op === 'resume' ? '战斗中断，重新出击' : '已撤离，领取战利品'} · ${label}`;
      try {
        const result = await request('/api/heist/run/' + op, run.role, {runId: id});
        assertRunning(run);
        state = validateView(result?.view ?? result);
        resumed = op === 'resume';
        if (op === 'claim' && state.activeRun?.escaped) throw new Error('战利品仍待领取，请检查装备或地图背包空间');
        window.PubSub?.publish?.('atlasMapChanged');
      } catch (error) {
        if (error instanceof RateLimitError) scheduleCooldown(error);
        else if (op === 'claim' && /背包.*(不足|已满)|空间不足/.test(error.message)) {
          status.textContent = '已撤离，等待整理装备或地图背包，30 秒后重试领取';
          await delay(30000, run.waitController.signal);
        } else if (error instanceof TypeError || error.name === 'TimeoutError' || error.httpStatus >= 500) {
          state = await read();
          if (state.activeRun?.escaped || state.activeRun?.canResume) throw error;
          continue;
        } else throw error;
        state = await read();
      }
    }
    assertRunning(run);
    const last = state.lastRun;
    if (last?.runId !== id || Boolean(last.blueprint) !== raid) throw new Error('战斗结算场次不符，请核对夺宝记录');
    if (raid && last.escaped && battle.wingIndex != null && state.activeCurio?.wingIndex !== battle.wingIndex) {
      throw new Error('待领展柜与本场偏厅不一致');
    }
    action.failed = !last.escaped;
    if (action.failed) run.lastResult = `撤离失败 · ${label}`;
    else if (!raid && !last.summary) throw new Error('未取得本场契约结算摘要');
    for (const topic of ['atlasMapChanged', 'currencyChanged', 'backpackChanged', 'skillStoneChanged']) {
      window.PubSub?.publish?.(topic);
    }
    return { ...last.summary, view: state };
  }

  async function executeBlueprint(view, action, run) {
    const { kind, blueprint, reward } = action;
    const claim = kind === 'claim';
    const reveal = kind === 'reveal';
    const path = claim ? '/curio/claim' : reveal ? '/blueprint/reveal' : '/blueprint/run';
    const body = claim ? { blueprintId: view.activeCurio.blueprintId, wingIndex: view.activeCurio.wingIndex,
      optionIndex: reward.index } : reveal ?
      { blueprintId: blueprint.id, revealer: action.revealer } : { blueprintId: blueprint.id };
    const rewardName = claim ? rewardNameFor(reward) : '';
    const description = claim ? `${action.discard ? '处理未命中展品' : '领取'} ${rewardName}` : reveal ?
      `揭露 ${blueprint.name} · ${action.revealerName}` : `突袭 ${blueprint.name} · 第 ${blueprint.completedWings + 1} 偏厅`;
    status.textContent = `正在${description}…`;
    run.touched = true;
    try {
      let before;
      if (action.discard) {
        before = await tryCleanup(run, () => curioInventory(run, reward), () => '展柜背包读取失败');
        assertRunning(run);
        const fresh = await readRunState(run);
        if (JSON.stringify(fresh?.activeCurio) !== JSON.stringify(view.activeCurio) ||
            !chooseCurio(fresh.activeCurio.options, run.replicaSelection).discard) {
          // 不使用旧的展柜编号。下一轮按新展柜重新选品。
          return fresh;
        }
        assertRunning(run);
      }
      const data = kind === 'raid' ? await fight(run, view, action, path, body) :
        await request(`/api/heist${path}`, run.role, body);
      if (!sameRole(run.role)) return view;
      const next = validateView(data?.view ?? data);
      if (!Array.isArray(next.blueprints) || !Object.hasOwn(next, 'activeCurio')) throw new Error('游戏返回的蓝图状态不完整');
      if (claim) {
        if (next.activeCurio) throw new Error('未能确认展品已领取');
        run.claimed++;
        run.lastResult = action.unlisted ? `已保留未收录的仿品暗金「${rewardName}」` : `最近领取 ${rewardName}`;
        if (action.discard) {
          status.textContent = `正在核对并丢弃「${rewardName}」…`;
          action.discarded = await tryCleanup(run, () => discardClaim(run, action, before, data),
            () => action.discardPending ? '展品丢弃结果待核对' : '已跳过展品清理');
          run.lastResult = action.discardPending ? `「${rewardName}」丢弃结果待核对，不重复提交` :
            action.discarded ? `未命中，已丢弃「${rewardName}」` :
            `无法确认可安全丢弃，已保留「${rewardName}」`;
        }
      } else if (reveal) {
        const revealed = next.blueprints.find(item => item.id === blueprint.id);
        if (!revealed || revealed.revealedWings <= blueprint.revealedWings) throw new Error('未能确认偏厅已揭露');
        run.revealed++;
      } else if (!action.failed) {
        if (!Array.isArray(next.activeCurio?.options) || next.activeCurio.options.length === 0) throw new Error('未能确认偏厅展柜已开启');
        if (next.activeCurio.blueprintId && blueprint.id && next.activeCurio.blueprintId !== blueprint.id) {
          throw new Error('本次突袭与待领展柜不一致');
        }
        run.raided++;
      }
      run.markersSpent += action.cost ?? 0;
      recordEarnings(run, view, next, action, data);
      return next;
    } catch (error) {
      if (error instanceof RateLimitError) throw error;
      throw new Error(`${description}时已停止 · ${error.message}`);
    }
  }

  // itemsDropped 混有地图、技能石等，按原结算位置记录装备。所有新增装备必须逐件匹配。
  function matchContractDrops(drops, added) {
    if (!added) return null;
    const remaining = [...added];
    const matched = new Map();
    for (const [position, drop] of drops.entries()) {
      const id = drop?.equipmentId ?? drop?.id;
      const name = typeof drop === 'string' ? drop : drop?.name || drop?.baseName;
      if (!id && !name) return null;
      const matches = item => (!id || id === item.id) &&
        (!name || name === item.name || name === item.baseName) &&
        (!drop?.baseId || drop.baseId === item.baseId) &&
        (drop?.itemLevel == null || drop.itemLevel === item.itemLevel);
      if (!added.some(matches)) continue;
      const index = remaining.findIndex(matches);
      if (index < 0) return null;
      matched.set(position, remaining.splice(index, 1)[0]);
    }
    return remaining.length ? null : matched;
  }

  async function discardContractDrops(run, action, before, drops) {
    const removed = action.discardedDrops;
    const readGains = async () => {
      const max = drops.length - removed.size;
      const after = await equipmentSnapshot(run, false, max);
      const count = after?.total - before.total;
      return amount(count) && count <= max ? inventoryGains(before, after, count) : null;
    };
    let gains = await retry429(run, readGains);
    const matched = matchContractDrops(drops, gains);
    if (!matched) {
      run.unconfirmedCount += drops.length;
      return;
    }

    const targets = [];
    action.equipmentIndices = new Set(matched.keys());
    matched.forEach((item, index) => {
      if (!amount(item.itemLevel) || !item.itemLevel) run.unconfirmedCount++;
      else if (keepEquipment(item, run.equipmentRules)) run.keptEquipment++;
      else if (item.itemLevel <= run.discardLevel) {
        if (protectedItem(item)) run.unconfirmedCount++;
        else targets.push(index);
      }
    });
    const remaining = new Set(gains.map(item => item.id));
    const sameDrops = () => gains && gains.length === remaining.size && gains.every(item => remaining.has(item.id));
    for (let start = 0; start < targets.length; start += 100) {
      const batch = targets.slice(start, start + 100);
      const equipmentIds = batch.map(index => matched.get(index).id);
      const success = await retry429(run, async retry => {
        if (retry) gains = await readGains();
        if (!sameDrops()) return false;
        const current = new Map(gains.map(item => [item.id, item]));
        if (batch.some(index => {
          const original = matched.get(index);
          const item = current.get(original.id);
          return protectedItem(item) || keepEquipment(item, run.equipmentRules) ||
            item.itemLevel !== original.itemLevel || item.baseId !== original.baseId ||
            item.name !== original.name || item.rarity !== original.rarity;
        })) return false;
        status.textContent = `正在丢弃未命中保留规则的契约装备 · ${equipmentIds.length} 件`;
        assertRunning(run);
        action.pendingDrops = new Set(batch);
        let result;
        try {
          result = await request('/api/equipment/destroyBatch', run.role, { equipmentIds });
        } catch (error) {
          if (error instanceof RateLimitError) action.pendingDrops = null;
          throw error;
        }
        if (result?.deletedCount !== equipmentIds.length) throw new Error('契约装备丢弃件数不一致');
        return true;
      });
      if (!success) {
        run.unconfirmedCount += targets.length - start;
        break;
      }
      // 删除件数已由服务端确认。回读只核对本批编号，其他掉落不影响已提交批次。
      const left = remaining.size - batch.length;
      const latest = await retry429(run, () => equipmentSnapshot(run, false, left));
      const deleted = new Set(equipmentIds);
      if (!latest || latest.items.some(item => deleted.has(item.id))) throw new Error('契约装备丢弃结果待核对');
      batch.forEach(index => removed.add(index));
      equipmentIds.forEach(id => remaining.delete(id));
      action.pendingDrops = null;
      run.discardedCount += batch.length;
      // 还有下一批时，仍要求剩余装备与契约掉落完全对应，变化则跳过后续清理。
      if (start + batch.length < targets.length) gains = inventoryGains(before, latest, left);
      window.PubSub?.publish?.('backpackChanged');
    }
  }

  function keepGem(gem, rules) {
    return rules.some(rule => (!rule.name || gem.name.includes(rule.name)) &&
      meetsValue(gem.level, rule.minLevel) && meetsValue(gem.quality, rule.minQuality) &&
      (rule.exceptional == null || !Array.isArray(gem.tags) || rule.exceptional === gem.tags.includes('卓越')));
  }

  // 契约只给 1 级技能石。按同名掉落数量选最低品质，可用旧宝石替代，不以背包顺序推断来源。
  async function discardGemGroup(run, action, name, positions) {
    const read = async () => {
      const bag = await pagedInventory(run, 'skillstones', new URLSearchParams({keyword: name}));
      if (!bag) throw new Error('技能石清单不完整');
      return bag.items.filter(item => item.name === name);
    };
    const items = await retry429(run, read);
    const candidates = items.filter(item => item.level === 1 && amount(item.quality) &&
      item.skillId && !protectedItem(item)).sort((a, b) => a.quality - b.quality).slice(0, positions.length);
    const targets = [];
    for (const [i, item] of candidates.entries()) {
      const gem = await retry429(run, () => request('/api/skillstone/' + encodeURIComponent(item.id), run.role));
      if (!gem?.inBackpack || gem.id !== item.id || gem.skillId !== item.skillId || gem.name !== name ||
          gem.level !== 1 || gem.quality !== item.quality || protectedItem(gem)) {
        run.skippedGems++;
        continue;
      }
      if (keepGem(gem, run.gemRules)) {
        run.keptGems++;
        continue;
      }
      targets.push({item, position: positions[i]});
    }
    if (!targets.length) return;
    const stoneIds = targets.map(({item}) => item.id);
    const sent = await retry429(run, async retry => {
      if (retry) {
        const current = await read();
        if (targets.some(({item}) => !current.some(gem => gem.id === item.id && gem.skillId === item.skillId &&
            gem.level === 1 && gem.quality === item.quality && !protectedItem(gem)))) return false;
      }
      assertRunning(run);
      status.textContent = `正在丢弃契约技能石「${name}」×${stoneIds.length}…`;
      targets.forEach(({position}) => action.removedGems.add(position));
      try {
        await request('/api/skillstone/destroy', run.role, {stoneIds});
      } catch (error) {
        if (error instanceof RateLimitError) targets.forEach(({position}) => action.removedGems.delete(position));
        throw error;
      }
      return true;
    });
    if (!sent) {
      run.skippedGems += targets.length;
      return;
    }
    const remaining = await retry429(run, read);
    for (const {item, position} of targets) {
      if (remaining.some(gem => gem.id === item.id)) {
        action.removedGems.delete(position);
        run.skippedGems++;
      } else run.discardedGems++;
    }
    window.PubSub?.publish?.('skillStoneChanged');
  }

  async function discardContractGems(run, action, drops) {
    const groups = new Map();
    action.removedGems = new Set();
    for (const [index, drop] of drops.entries()) {
      if (action.equipmentIndices?.has(index) || drop?.equipmentId || drop?.mapId ||
          (drop?.level != null && drop.level !== 1)) continue;
      const label = typeof drop === 'string' ? drop : drop?.name;
      if (typeof label !== 'string') continue;
      const name = label.trim().replace(/^技能(?:宝)?石[：:]\s*/, '');
      if (!name) continue;
      // 单靠名称就能确认保留时，无需再查背包或详情。
      if (run.gemRules.some(rule => typeof rule.name === 'string' && rule.name && name.includes(rule.name) &&
          rule.exceptional == null && rule.minLevel == null && rule.minQuality == null)) {
        run.keptGems++;
        continue;
      }
      if (!groups.has(name)) groups.set(name, []);
      groups.get(name).push(index);
    }
    for (const [name, positions] of groups) {
      await tryCleanup(run, () => discardGemGroup(run, action, name, positions), () => `已跳过技能石「${name}」清理或结果待核对`);
    }
  }

  async function execute(view, action, run) {
    const { kind, contract, rogue, offer } = action;
    const path = kind === 'run' ? '/contract/run' : `/whakano/${kind}`;
    const body = kind === 'run' ? { contractId: contract.id, rogueId: rogue.id } :
      kind === 'buy' ? { offerId: offer.id } : {};
    const skill = rogue?.jobs?.find(entry => entry?.job === contract.job);
    const training = amount(skill?.maxLevel) ? ` · ${skill.jobName || skill.job} ${skill.level}/${skill.maxLevel}` : '';
    const description = kind === 'run' ? `出击 ${contract.name} · ${rogue.name}${training}` :
      kind === 'buy' ? `购买 ${offer.contract.name}` : '刷新瓦卡诺商店';
    status.textContent = `正在${description}…`;
    run.touched = true;
    try {
      const mapsBefore = kind === 'run' && run.mapRules?.length && contract.rewardRooms?.includes('Maps') ?
        await tryCleanup(run, () => contractMaps(run), () => '地图背包读取失败') : null;
      const before = kind === 'run' && !action.existing && run.equipmentRules?.length ?
        await tryCleanup(run, () => equipmentSnapshot(run), () => '契约背包读取失败') : null;
      assertRunning(run);
      const data = kind === 'run' ? await fight(run, view, action, path, body) :
        await request(`/api/heist${path}`, run.role, body);
      if (!sameRole(run.role)) return view;
      const next = validateView(data?.view ?? data);
      if (kind === 'run' && !action.failed) {
        if (!action.existing && ((!next.lastRun && next.completedContracts <= view.completedContracts) ||
            next.contracts.some(item => item.id === contract.id))) {
          throw new Error('未能确认契约已完成');
        }
        run.completed++;
        if (run.purchasedId === contract.id) run.purchasedId = null;
        run.lastResult = `最近完成 ${data.contractName || contract.name} · ${data.rogueName || rogue.name}`;
        const singleRun = !action.existing && next.completedContracts === view.completedContracts + 1;
        if (mapsBefore && singleRun && canContinue(run)) {
          await tryCleanup(run, () => discardContractMaps(run, action, mapsBefore, data),
            () => action.removedMaps?.size ? '契约地图丢弃结果待核对' : '已跳过契约地图清理');
        }
        const drops = action.equipmentDrops || data.itemsDropped;
        if (run.equipmentRules?.length && Array.isArray(drops) && drops.length) {
          // 契约已经结算，后续限流只重试背包核对及丢弃，不重发契约。
          if (before && singleRun && canContinue(run)) {
            action.discardedDrops = new Set();
            await tryCleanup(run, () => discardContractDrops(run, action, before, drops),
              () => action.pendingDrops ? '契约装备丢弃结果待核对' : '已跳过契约装备清理');
          } else run.unconfirmedCount += drops.length;
        }
        if (run.gemRules?.length && singleRun && canContinue(run) && contract.rewardRooms?.includes('Gems') &&
            Array.isArray(drops) && drops.length) {
          await discardContractGems(run, action, drops);
        }
      } else if (kind === 'buy') {
        const newContracts = next.contracts.filter(item => !view.contracts.some(previous => previous.id === item.id));
        if (newContracts.length !== 1 || next.whakanoStock.some(item => item.id === offer.id)) {
          throw new Error('未能确认新购契约已入库');
        }
        run.bought++;
        run.purchasedId = newContracts[0].id;
      } else if (kind === 'refresh') {
        run.refreshed++;
      }
      run.goldSpent += action.cost ?? 0;
      recordEarnings(run, view, next, action, data);
      return next;
    } catch (error) {
      if (error instanceof RateLimitError) throw error;
      throw new Error(`${description}后已停止 · ${error.message}`);
    }
  }

  async function nextAction(view, run) {
    if (view.activeRun) {
      const battle = view.activeRun;
      const raid = Boolean(battle.blueprint);
      if (!run.chain && raid !== run.blueprint) return `已有进行中的${raid ? '蓝图' : '契约'}，请使用对应的自动模式`;
      run.blueprint = raid;
      // 接管时入场费已扣，且没有本次出击前的背包快照。
      return raid ? { kind: 'raid', existing: true, cost: 0, blueprint: {
        id: battle.blueprintId, name: battle.name, completedWings: (battle.wingIndex || 1) - 1
      }} : { kind: 'run', existing: true, contract: {
        id: battle.contractId, name: battle.name, markerFee: 0
      }, rogue: { name: battle.rogueName || '盗贼' } };
    }
    if (!run.blueprint) return selectAction(view, run);
    const pending = pendingBlueprints(view, run.blueprintTypes);
    if (run.chain) {
      run.blueprintCount = pending.length;
      // 即使最后一张已从列表移除，也要先领完展柜再回到契约。
      if (!pending.length && !view.activeCurio) {
        run.blueprint = false;
        return selectAction(view, run);
      }
    }
    // 未展开设置时也要分清已选仿品与未收录暗金。只在首次遇到仿品装备时按需读图鉴。
    const options = view.activeCurio?.options;
    if (!run.catalogueChecked && Array.isArray(options) && options.some(item => item?.kind === 'replicaUnique')) {
      run.catalogueChecked = true;
      await loadReplicaCatalogue();
      assertRunning(run);
    }
    return selectBlueprintAction(view, run, pending);
  }

  function syncBlueprintStock(run, view) {
    if (!run.chain || run.blueprint) return;
    run.blueprintCount = pendingBlueprints(view, run.blueprintTypes).length;
    run.uncheckedBlueprints = 0;
    run.blueprint = run.blueprintCount >= blueprintThreshold;
  }

  async function cycle(run) {
    if (!canContinue(run)) return run.stopReason;
    latestEarnings = run.earnings = emptyEarnings();
    totalEarnings = readEarnings(run.role.id);
    earningsScope.value = 'run';
    earningsSaveFailed = false;
    renderEarnings();
    if (run.discardMaps || run.discardLevel || run.discardGems) {
      status.textContent = '正在读取本轮契约保留规则…';
      await readContractRules(run);
      assertRunning(run);
    }
    let view = await retry429(run, () => readRunState(run), status, true);
    if (!canContinue(run)) return run.stopReason;
    syncBlueprintStock(run, view);
    while (canContinue(run)) {
      const result = await retry429(run, async retry => {
        // 契约结算直接累计掉落。满 20 张时复用蓝图首次付款前的状态核对。
        const switching = run.chain && !run.blueprint && run.blueprintCount + run.uncheckedBlueprints >= blueprintThreshold;
        let action = retry || switching ? null : await nextAction(view, run);
        if (!action || (action.cost && run.touched)) {
          view = await readRunState(run);
          assertRunning(run);
          if (retry || switching) syncBlueprintStock(run, view);
          action = await nextAction(view, run);
        }
        updateSummary(run, view);
        const perform = run.blueprint ? executeBlueprint : execute;
        return typeof action === 'string' ? action : perform(view, action, run);
      }, status, true);
      if (typeof result === 'string') return result;
      view = result;
      // 新版战斗结算通常带回完整库存。只有旧回包缺清单时才按掉落数估算何时需要核对。
      if (run.chain && !run.blueprint && run.blueprintTypes.size && Array.isArray(view.blueprints) && Object.hasOwn(view, 'activeCurio')) {
        run.blueprintCount = pendingBlueprints(view, run.blueprintTypes).length;
        run.uncheckedBlueprints = 0;
      }
      if (!canContinue(run)) updateSummary(run, view);
    }
    return run.stopReason;
  }

  async function start(blueprint) {
    if (active) return;
    const current = role();
    if (!current.id || !current.token) {
      status.textContent = '请先登录并选择角色。';
      return;
    }
    const chain = !blueprint && autoBlueprints.checked;
    const goldFloor = floorInput.valueAsNumber;
    const markerFloor = markerInput.valueAsNumber;
    const discardLevel = !blueprint && contractDiscard.checked ?
      (contractLevel.value === '' && !contractLevel.validity.badInput ? Infinity : contractLevel.valueAsNumber) : 0;
    if (!blueprint && contractDiscard.checked && discardLevel !== Infinity && (!amount(discardLevel) || !discardLevel)) {
      status.textContent = '契约装备丢弃物等必须为正整数。';
      contractLevel.focus();
      return;
    }
    if (!blueprint && !amount(goldFloor)) {
      status.textContent = '请输入非负整数作为金币下限。';
      floorInput.focus();
      return;
    }
    if ((blueprint || chain) && !amount(markerFloor)) {
      status.textContent = '请输入非负整数作为印记下限。';
      markerInput.focus();
      return;
    }
    if (!blueprint) {
      localStorage.setItem(settingKey(current.id, 'gold-floor'), String(goldFloor));
      saveContractDiscard();
    }
    if (blueprint || chain) localStorage.setItem(settingKey(current.id, 'marker-floor'), String(markerFloor));
    const run = {
      role: current, blueprint, chain, goldFloor, markerFloor, background: true,
      contractTypes: selectedTypes('contract'), blueprintTypes: selectedTypes('blueprint'), uncheckedBlueprints: 0,
      discardLevel, discardedCount: 0, keptEquipment: 0, unconfirmedCount: 0, cleanupIssues: 0,
      discardMaps: !blueprint && discardMaps.checked, discardedMaps: 0, keptMaps: 0, skippedMaps: 0,
      discardGems: !blueprint && discardGems.checked, discardedGems: 0, keptGems: 0, skippedGems: 0,
      raided: 0, revealed: 0, claimed: 0, markersSpent: 0, replicaSelection,
      completed: 0, bought: 0, refreshed: 0, goldSpent: 0
    };
    summary.hidden = true;
    await runAssistant(run, cycle, blueprint ? '正在读取蓝图与展柜状态…' : '正在读取契约与盗贼状态…');
  }

  function setBusy(busy) {
    if (busy) {
      themePreview = null;
      themeInfo.textContent = '';
    }
    for (const filter of typeFilters) filter.querySelector('fieldset').disabled = busy;
    for (const control of [startButton, blueprintButton, equipButton, autoBlueprints, contractDiscard, contractLevel, discardMaps, discardGems, floorInput, markerInput, replicaSettings, gearSettings]) {
      control.disabled = busy;
    }
    stopButton.disabled = !busy;
    stopButton.hidden = !busy;
  }

  function runAssistant(run, task, loading) {
    return packTasks.run('heist', {
      title: () => task === equipGear ? '盗贼配装' : run.blueprint ? '夺宝蓝图' : '夺宝契约',
      nodes: [status, summary], anchor: panel, cancel: () => stopButton.click()
    }, () => runHeist(run, task, loading));
  }

  async function runHeist(run, task, loading) {
    run.waitController = new AbortController();
    active = run;
    setBusy(true);
    status.textContent = loading;
    mount();
    try {
      const reason = navigator.locks ? await navigator.locks.request(panelId, { ifAvailable: true }, lock =>
        lock ? task(run) : '另一个标签页正在运行夺宝奇兵助手') : await task(run);
      status.textContent = [reason, run.lastResult].filter(Boolean).join('。');
    } catch (error) {
      status.textContent = [error.message || '夺宝奇兵请求失败', run.lastResult].filter(Boolean).join('。');
    } finally {
      active = null;
      setBusy(false);
      if (run.touched && sameRole(run.role) && Date.now() >= cooldownUntil) {
        heistPage()?.querySelector(':scope > header button')?.click();
      }
      mount();
    }
  }
  startButton.addEventListener('click', () => void start(false));
  blueprintButton.addEventListener('click', () => void start(true));
  function saveContractDiscard() {
    if (!shownRole || active) return;
    const level = contractLevel.value === '' && !contractLevel.validity.badInput ? null : contractLevel.valueAsNumber;
    localStorage.setItem(settingKey(shownRole, 'contract-discard'), JSON.stringify({
      enabled: contractDiscard.checked && (level === null || (amount(level) && level > 0)), level,
      maps: discardMaps.checked, gems: discardGems.checked
    }));
  }
  contractDiscard.addEventListener('change', saveContractDiscard);
  contractLevel.addEventListener('change', saveContractDiscard);
  discardMaps.addEventListener('change', saveContractDiscard);
  discardGems.addEventListener('change', saveContractDiscard);
  autoBlueprints.addEventListener('change', () => {
    if (shownRole && !active) localStorage.setItem(settingKey(shownRole, 'auto-blueprints'), autoBlueprints.checked ? '1' : '0');
    mount();
  });
  gearSettings.addEventListener('change', () => {
    if (shownRole && !active) saveGearWeights(shownRole);
  });
  equipButton.addEventListener('click', () => {
    if (active) return;
    const current = role();
    if (!current.id || !current.token) {
      status.textContent = '请先登录并选择角色。';
      return;
    }
    const weights = saveGearWeights(current.id);
    if (!weights) {
      status.textContent = '请为每项装备词缀填写非负分数。';
      return;
    }
    summary.hidden = true;
    void runAssistant({ role: current, weights }, equipGear, '正在读取盗贼技能及装备…');
  });

  stopButton.addEventListener('click', () => {
    if (!active) return;
    stopRun(active, '已手动停止');
    stopButton.disabled = true;
    status.textContent = cooldownUntil > Date.now() ? '正在停止…' : '正在停止，等待当前步骤返回…';
  });

  function activeTab(page) {
    const tabs = page?.querySelector('.heist-tabs');
    const selected = tabs?.querySelector('[role="tab"][aria-selected="true"]');
    const controls = selected?.getAttribute('aria-controls');
    const target = controls && document.getElementById(controls);
    const pane = target && tabs.contains(target) ? target : tabs?.querySelector('.ant-tabs-tabpane-active');
    if (!pane) return {};
    const label = selected?.textContent.trim();
    const tabId = pane.getAttribute('aria-labelledby');
    const mode = heistTabs.find(([key, title]) => label?.startsWith(title) || tabId?.endsWith(`-tab-${key}`))?.[0];
    return { pane, mode };
  }

  function mount() {
    if (active) canContinue(active);
    const { pane, mode } = activeTab(heistPage());
    const host = (mode || active) ? pane : null;
    const floating = !host && Boolean(active?.background);
    if (!host && !floating) {
      if (panel.parentElement) panel.remove();
      return;
    }
    panel.toggleAttribute('data-floating', floating);
    for (const section of modeSections) section.hidden = section.dataset.mode !== mode || floating;
    const wasFloating = earningsDetails.hidden;
    earningsDetails.hidden = floating;
    if (floating) panel.remove();
    else if (host && panel.parentElement !== host) host.prepend(panel);
    if (wasFloating && !floating) renderEarnings();
    // 两个页签共用同一个印记下限输入框，切页时保留尚未保存的改动。
    const id = role().id;
    if (!active && shownRole !== id) autoBlueprints.checked = localStorage.getItem(settingKey(id, 'auto-blueprints')) !== '0';
    const before = mode === 'contracts' && autoBlueprints.checked ? autoBlueprints.parentElement : blueprintButton;
    const markerLabel = markerInput.parentElement;
    if (markerLabel.nextElementSibling !== before) before.before(markerLabel);
    if (active || shownRole === id) return;
    shownRole = id;
    themePreview = null;
    themeInfo.textContent = '';
    for (const filter of typeFilters) {
      const kind = filter.dataset.typeFilter;
      let saved;
      try { saved = id && JSON.parse(localStorage.getItem(settingKey(id, kind + '-types'))); } catch { /* 默认不限 */ }
      renderTypes(kind, new Set(Array.isArray(saved) ? saved.filter(key => typeof key === 'string' && key) : []));
    }
    const weights = gearWeights(id);
    for (const input of gearInputs) input.value = weights[input.dataset.affix];
    latestEarnings = undefined;
    totalEarnings = readEarnings(id);
    earningsScope.value = 'total';
    earningsSaveFailed = false;
    renderEarnings();
    floorInput.value = id ? localStorage.getItem(settingKey(id, 'gold-floor')) ?? '' : '';
    let cleanup;
    try { cleanup = id && JSON.parse(localStorage.getItem(settingKey(id, 'contract-discard'))); } catch { /* 损坏的设置不启用丢弃 */ }
    const validLevel = amount(cleanup?.level) && cleanup.level > 0;
    contractDiscard.checked = (validLevel || cleanup?.level === null) && cleanup.enabled === true;
    discardMaps.checked = cleanup?.maps === true;
    discardGems.checked = cleanup?.gems === true;
    contractLevel.value = validLevel ? cleanup.level : '';
    markerInput.value = id ? localStorage.getItem(settingKey(id, 'marker-floor')) ?? '0' : '';
    replicaSelection = defaultSelection();
    replicaSearch.value = rewardFilter.value = currencyFilter.value = '';
    if (id) {
      try {
        const saved = JSON.parse(localStorage.getItem(settingKey(id, 'replicas')));
        if (typeof saved?.defaultSelected === 'boolean' && Array.isArray(saved.exceptions)) {
          const order = Array.isArray(saved.order) ? [...new Set(saved.order.filter(key => typeof key === 'string' && key))] : [];
          replicaSelection.defaultSelected = saved.defaultSelected;
          replicaSelection.exceptions = new Set(saved.exceptions);
          replicaSelection.order = order;
          if (Array.isArray(saved.extras)) replicaSelection.extras = new Set(saved.extras);
          replicaSelection.discardFirst = saved.discardFirst === true;
        }
      } catch { /* 使用默认全选。 */ }
    }
    if (catalogueState !== '图鉴已加载') catalogueState = '';
    renderReplicas();
    if (replicaDetails.open) void loadReplicaCatalogue();
    summary.hidden = true;
    status.textContent = id ? '' : '请先登录并选择角色。';
  }

  new MutationObserver(mount).observe(document.body, {
    childList: true, subtree: true, attributes: true, attributeFilter: ['aria-selected', 'aria-hidden']
  });
  window.addEventListener('popstate', mount);
  window.addEventListener('storage', event => {
    mount();
    if (!active && shownRole && event.key === settingKey(shownRole, 'earnings')) {
      totalEarnings = readEarnings(shownRole);
      renderEarnings();
    }
  });
  window.addEventListener('pagehide', () => {
    if (active) stopRun(active, '页面已关闭或重载');
  });
  mount();
})();
} catch (error) {
  console.error('[玩法整合包] FPOE 夺宝奇兵助手 初始化失败', error);
}

// FPOE帝王迷宫助手.user.js · 1.0.0
try {
(() => {
  'use strict';

  const api = '/api';
  const storageKey = character => `fpoe.labyrinth-assistant.${character}`;
  const currentCharacter = () => localStorage.getItem('character_id');
  const onLabyrinth = () => /^\/labyrinth\/?$/.test(location.pathname);
  const exceptionalNames = new Map([
    ['Empower_Support', '赋予(辅)'],
    ['Enlighten_Support', '启蒙(辅)'],
    ['Enhance_Support', '增幅(辅)']
  ]);
  const fontNames = new Map([
    ['exceptional', '卓越辅助兑换'], ['experience', '注入经验'], ['craft', '指定宝石改造'], ['quality', '提高品质']
  ]);
  const chestNames = ['帝王通货宝匣', '命运密匣'];
  const transmutationCurrencyId = '4';
  const previewKinds = new Set(['transfigure_same_gem', 'transfigure_same_color']);
  const validOffer = item => !item.corruptedOnly && Number.isInteger(item.index) && item.index >= 0;
  const fontKind = (offers, type) => offers.find(offer => offer.kind?.type === type);
  const nameOf = stone => stone.name || stone.displayName || stone.skillId || '技能石';
  const isBackpackStone = stone => stone.status == null || Number(stone.status) === 0;
  const canGainExperience = stone => !stone.corrupted && isBackpackStone(stone) && Number(stone.levelUpExp) > 0;
  const trainingNameKey = name => name.normalize('NFKC').trim().replace(/\s+/gu, ' ').toLowerCase();
  const compareExperience = (a, b) => b.level - a.level || b.exp - a.exp;
  const qualityOf = stone => Number(stone.quality ?? 0);
  const compareQuality = (a, b) => qualityOf(b) - qualityOf(a) || compareExperience(a, b);
  const canGainQuality = (stone, goal) => isBackpackStone(stone) && !stone.corrupted && qualityOf(stone) < goal;
  const positiveInteger = value => Number.isSafeInteger(value) && value > 0;
  const defaultSettings = () => ({
    tier: '', experience: false, queue: [], experienceNames: [], exceptional: false, targets: [], quantity: 1,
    craft: false, craftTarget: '', craftQuantity: 1, quality: false, qualityQueue: [], qualityNames: [], qualityGoal: 20,
    fontOrder: [...fontNames.keys()], buy: false, skipMissing: false, allowImproved: false,
    chestMode: 'position', keepChamber: false, collapseOnStart: false
  });
  class MissingMaterial extends Error {}
  const messages = new Intl.NumberFormat('zh-CN');
  let page = null;
  let character = null;
  let job = null;
  let materialPause = null;
  let refreshJob = null;
  let settings = defaultSettings();
  let view = null;
  let stones = null;
  let knownStones = new Map();
  let outcome = null;
  let craftCatalog = null;
  let scanQueued = false;

  function uniqueTrainingNames(names) {
    return [...new Map(names.filter(name => typeof name === 'string' && trainingNameKey(name))
      .map(name => [trainingNameKey(name), name.trim()])).values()];
  }

  function findTrainingTarget(inventory, queue, names, eligible, compare) {
    const queued = queue.map(id => inventory.get(id)).find(stone => stone && eligible(stone));
    if (queued || !names.length) return queued;
    const candidates = [...inventory.values()].filter(eligible).sort(compare);
    for (const name of names) {
      const key = trainingNameKey(name);
      const candidate = candidates.find(stone => trainingNameKey(nameOf(stone)) === key);
      if (candidate) return candidate;
    }
    return null;
  }

  function findExperienceTarget(options, inventory) {
    return findTrainingTarget(inventory, options.queue, options.experienceNames, canGainExperience, compareExperience);
  }

  function loadSettings(id) {
    try {
      const data = JSON.parse(localStorage.getItem(storageKey(id)));
      if (data) return {
        tier: typeof data.tier === 'string' ? data.tier : '',
        experience: data.experience === true,
        queue: Array.isArray(data.queue) ? [...new Set(data.queue.filter(id => typeof id === 'string' && id))] : [],
        experienceNames: Array.isArray(data.experienceNames) ? uniqueTrainingNames(data.experienceNames) : [],
        exceptional: data.exceptional === true,
        targets: Array.isArray(data.targets) ? [...new Set(data.targets.filter(id => exceptionalNames.has(id)))] : [],
        quantity: positiveInteger(data.quantity) ? data.quantity : 1,
        craft: data.craft === true,
        craftTarget: typeof data.craftTarget === 'string' ? data.craftTarget : '',
        craftQuantity: positiveInteger(data.craftQuantity) ? data.craftQuantity : 1,
        quality: data.quality === true,
        qualityQueue: Array.isArray(data.qualityQueue) ? [...new Set(data.qualityQueue.filter(id => typeof id === 'string' && id))]
          : (typeof data.qualityTarget === 'string' && data.qualityTarget ? [data.qualityTarget] : []),
        qualityNames: Array.isArray(data.qualityNames) ? uniqueTrainingNames(data.qualityNames) : [],
        qualityGoal: positiveInteger(data.qualityGoal) && data.qualityGoal <= 20 ? data.qualityGoal : 20,
        fontOrder: [...new Set([...(Array.isArray(data.fontOrder) ? data.fontOrder.filter(key => fontNames.has(key)) : []), ...fontNames.keys()])],
        buy: data.buy === true,
        skipMissing: data.skipMissing === true,
        allowImproved: data.allowImproved === true,
        chestMode: data.chestMode === 'whitelist' ? 'whitelist' : 'position',
        keepChamber: data.keepChamber === true,
        collapseOnStart: data.collapseOnStart === true
      };
    } catch { /* A fresh configuration is usable if storage is unavailable. */ }
    return defaultSettings();
  }

  function saveSettings({ keepPause = false } = {}) {
    if (!character || character !== currentCharacter()) return;
    if (!keepPause) {
      materialPause = null;
      buyResumeSlot.hidden = true;
    }
    try {
      localStorage.setItem(storageKey(character), JSON.stringify(settings));
    } catch {
      setStatus('设置仅在本页生效，无法保存到浏览器');
    }
  }

  function assertCurrent(task) {
    task.signal.throwIfAborted();
    if (!task.character || task.character !== currentCharacter()) throw new Error('角色已切换，自动操作已停止');
  }

  function delay(ms, signal) {
    return new Promise((resolve, reject) => {
      signal.throwIfAborted();
      const timer = setTimeout(() => {
        signal.removeEventListener('abort', cancel);
        resolve();
      }, ms);
      function cancel() {
        clearTimeout(timer);
        reject(signal.reason);
      }
      signal.addEventListener('abort', cancel, { once: true });
    });
  }

  async function request(task, path, body) {
    const write = body !== undefined;
    for (let attempt = 0; ; attempt++) {
      assertCurrent(task);
      const token = localStorage.getItem('token');
      if (!token) throw new Error('请先登录并选择角色');
      const headers = { Authorization: `Bearer ${token}`, CharacterId: task.character };
      const timeout = AbortSignal.timeout(15000);
      const options = { headers, cache: 'no-store', signal: AbortSignal.any([task.signal, timeout]) };
      if (write) {
        // Let a submitted operation settle when Stop is clicked. Never retry a write.
        options.signal = timeout;
        options.method = 'POST';
        options.body = JSON.stringify(body);
        headers['Content-Type'] = 'application/json';
      }
      const response = await fetch(api + path, options);
      if (!write && response.status === 429 && attempt < 2) {
        const hint = response.headers.get('Retry-After');
        const seconds = hint?.trim() ? Number(hint) : NaN;
        const wait = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(hint) - Date.now();
        await delay(Math.max(1000, Number.isFinite(wait) ? wait : (attempt + 1) * 5000), task.signal);
        continue;
      }
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.success) {
        throw new Error(payload?.message || `迷宫请求失败（HTTP ${response.status}）`);
      }
      assertCurrent(task);
      return payload.data;
    }
  }

  function stateOf(data) {
    const next = data?.view ?? data;
    if (!Array.isArray(next?.tiers) || !Object.hasOwn(next, 'activeRun') || !Object.hasOwn(next, 'chamber')) {
      throw new Error('无法识别迷宫状态');
    }
    return next;
  }

  async function readState(task) {
    const next = stateOf(await request(task, '/labyrinth'));
    view = next;
    return next;
  }

  async function readStones(task) {
    const found = new Map();
    let total;
    for (let index = 1; ; index++) {
      const data = await request(task, `/character/skillstones/${index}`);
      if (!Array.isArray(data?.items) || !Number.isSafeInteger(data.total) || data.total < 0) {
        throw new Error('无法识别技能石背包分页');
      }
      total ??= data.total;
      if (total !== data.total || data.items.some(stone => !stone?.id || found.has(stone.id))) {
        throw new Error('读取期间技能石背包发生变化，请重试');
      }
      for (const stone of data.items) found.set(stone.id, stone);
      if (found.size === total) {
        for (const id of [...settings.queue, ...settings.qualityQueue]) {
          if (found.has(id)) knownStones.set(id, found.get(id));
        }
        return found;
      }
      if (!data.items.length || found.size > total) throw new Error('技能石背包分页不完整，请重试');
    }
  }

  async function refreshRunStones(task) {
    stones = await readStones(task);
    task.hasFreshStones = true;
  }

  function publish(task, topics) {
    const bus = window.PubSub;
    if (task.character !== currentCharacter()) return;
    for (const topic of topics) bus?.publish?.(topic);
  }

  function assertWriteAllowed() {
    if (localStorage.getItem('labyrinthBotV2.autoResume') === 'true') {
      throw new Error('旧迷宫助手仍在运行，请先停止');
    }
  }

  async function write(task, endpoint, body, topics = []) {
    assertWriteAllowed();
    const data = await request(task, '/labyrinth' + endpoint, body);
    view = stateOf(data);
    publish(task, topics);
    return data;
  }

  function refreshNative() {
    if (!onLabyrinth()) return;
    page?.querySelector('.league-header-actions button')?.click();
  }

  function checkChamber(chamber) {
    if (!chamber) return;
    if (chamber.pendingPreview) throw new Error('神圣之泉有待处理的工艺预览，请处理后再启动');
    if (!Number.isInteger(chamber.remainingFontUses) || chamber.remainingFontUses < 0
        || !Number.isInteger(chamber.remainingKeys) || chamber.remainingKeys < 0) {
      throw new Error('无法核对升华圣室的剩余次数');
    }
  }

  async function verifyOffer(task, chamber, offer) {
    const latest = (await readState(task)).chamber;
    checkChamber(latest);
    if (latest?.tier !== chamber.tier || latest?.remainingFontUses !== chamber.remainingFontUses
        || latest?.remainingKeys !== chamber.remainingKeys
        || !latest?.fontOffers?.some(item => validOffer(item) && item.index === offer.index
          && JSON.stringify(item.kind) === JSON.stringify(offer.kind))) {
      throw new Error('核对宝石期间神圣之泉已变化，请检查圣室后重试');
    }
  }

  async function applyFont(task, chamber, offer, stone) {
    await verifyOffer(task, chamber, offer);
    await write(task, '/font/apply', { offerIndex: offer.index, skillStoneId: stone.id },
      ['backpackChanged', 'skillStoneChanged', 'currencyChanged']);
    checkChamber(view.chamber);
    if (!view.chamber || view.chamber.remainingFontUses !== chamber.remainingFontUses - 1) {
      throw new Error('未确认神圣之泉本次消耗，已暂停');
    }
    await refreshRunStones(task);
  }

  async function injectExperience(task, chamber, offer) {
    const target = findExperienceTarget(task.options, stones);
    if (!target) return false;
    await applyFont(task, chamber, offer, target);
    const after = stones.get(target.id);
    if (!after || after.skillId !== target.skillId || !(Number(after.level) > Number(target.level)
        || (Number(after.level) === Number(target.level) && Number(after.exp) > Number(target.exp)))) {
      throw new Error('未确认目标宝石获得经验，已暂停');
    }
    task.injections++;
    setOutcome(task, `${nameOf(after)} · Lv.${target.level} → Lv.${after.level} · 已注入经验`);
    return true;
  }

  function hasExceptionalGoal(task) {
    return task.options.exceptional && task.options.targets.some(id => (task.rewards.get(id) ?? 0) < task.options.quantity);
  }

  function findQualityTarget(options) {
    return findTrainingTarget(stones, options.qualityQueue, options.qualityNames,
      stone => canGainQuality(stone, options.qualityGoal), compareQuality);
  }

  async function shopCatalog(task) {
    if (!task.shop) {
      const shop = await request(task, '/shop');
      if (!Array.isArray(shop)) throw new Error('无法读取普通辅助宝石目录');
      task.shop = shop.filter(item => item.type === 1 && typeof item.itemId === 'string'
        && !exceptionalNames.has(item.itemId) && !/^Awakened_|^Vaal_/i.test(item.itemId) && !/强辅|卓越/.test(item.name));
    }
    return task.shop;
  }

  const isSupportItem = item => Boolean(item.tags?.includes('辅助') || /_Support$/i.test(item.itemId));

  async function loadCraftCatalog(task) {
    const [skills, shop] = await Promise.all([request(task, '/skills'), shopCatalog(task)]);
    if (!skills || Array.isArray(skills) || typeof skills !== 'object') throw new Error('无法读取技能图鉴');
    const shopIds = new Set(shop.map(item => item.itemId));
    const targets = new Map(Object.entries(skills).filter(([id, gem]) => /_of_/i.test(id)
      && !/_Support|^Vaal_/i.test(id) && !shopIds.has(id) && gem?.name && [1, 2, 3].includes(gem.type))
      .map(([id, gem]) => [id, { id, name: gem.name, color: gem.type }]));
    return { skills, targets };
  }

  function hasCraftGoal(task) {
    return task.options.craft && task.crafted < task.options.craftQuantity;
  }

  function protectedTrainingNames(options) {
    return new Set([
      ...(options.experience ? options.experienceNames : []),
      ...(options.quality ? options.qualityNames : [])
    ].map(trainingNameKey));
  }

  async function materialOptions(task, spec) {
    const shop = await shopCatalog(task);
    const protectedNames = protectedTrainingNames(task.options);
    return shop.filter(item => isSupportItem(item) === spec.support && (!spec.base || item.itemId === spec.base)
      && !protectedNames.has(trainingNameKey(item.name || item.itemId))
      && (!spec.color || task.catalog.skills[item.itemId]?.type === spec.color));
  }

  function pickMaterial(task, catalog, source = stones.values()) {
    const ids = new Set(catalog.map(item => item.itemId));
    const protectedNames = protectedTrainingNames(task.options);
    const protectedIds = new Set([...task.options.queue, ...(task.options.quality ? task.options.qualityQueue : [])]);
    return [...source].filter(stone => ids.has(stone.skillId) && isBackpackStone(stone)
      && !stone.isVaal && !stone.corrupted && !protectedIds.has(stone.id)
      && !protectedNames.has(trainingNameKey(nameOf(stone)))
      && (task.options.allowImproved || (Number(stone.level) === 1 && Number(stone.quality ?? 0) === 0
        && Number(stone.exp ?? 0) === 0)))
      .sort((a, b) => a.level - b.level || (a.quality ?? 0) - (b.quality ?? 0) || (a.exp ?? 0) - (b.exp ?? 0))[0];
  }

  async function purchaseOption(task, catalog) {
    if (!task.options.buy || !catalog.length) return null;
    const wallet = await request(task, '/character/currency?refresh=true');
    if (!(Number(wallet?.orbOfTransmutation) >= 1)) return null;
    return catalog.find(entry => entry.price?.[transmutationCurrencyId] === 1 && Object.keys(entry.price).length === 1) ?? null;
  }

  async function materialFor(task, catalog, label, chamber, offer) {
    const existing = pickMaterial(task, catalog);
    if (existing) return existing;
    const item = await purchaseOption(task, catalog);
    if (!item) {
      throw new MissingMaterial(`缺少${label}${task.options.buy ? '，没有合适的蜕变石商品或蜕变石不足' : ''}`);
    }
    await verifyOffer(task, chamber, offer);
    const before = stones;
    assertWriteAllowed();
    await request(task, '/shop/buy', { itemId: item.itemId, quantity: 1 });
    publish(task, ['currencyChanged', 'backpackChanged']);
    await refreshRunStones(task);
    const source = pickMaterial(task, [item], [...stones.values()].filter(stone => !before.has(stone.id)));
    if (!source) throw new Error('买入后未在背包确认新增材料，已暂停');
    setOutcome(task, `补货 ${nameOf(source)} · 蜕变石 ×1`);
    return source;
  }

  async function exchangeExceptional(task, chamber, offer) {
    const material = await materialFor(task, await materialOptions(task, { support: true }), '普通辅助宝石', chamber, offer);
    const previous = stones;
    await applyFont(task, chamber, offer, material);
    const rewards = [...stones.values()].filter(stone => exceptionalNames.has(stone.skillId)
      && previous.get(stone.id)?.skillId !== stone.skillId);
    const source = stones.get(material.id);
    if (rewards.length !== 1 || source?.skillId === material.skillId) {
      throw new Error('未能核对本次卓越兑换，请检查背包和圣室');
    }
    const reward = rewards[0];
    task.rewards.set(reward.skillId, (task.rewards.get(reward.skillId) ?? 0) + 1);
    setOutcome(task, `兑换获得 ${exceptionalNames.get(reward.skillId)}`);
  }

  async function improveQuality(task, chamber, offer) {
    const target = findQualityTarget(task.options);
    if (!target) return false;
    await applyFont(task, chamber, offer, target);
    const after = stones.get(target.id);
    if (!after || after.skillId !== target.skillId || !(qualityOf(after) > qualityOf(target))) {
      throw new Error('未确认目标宝石品质提高，已暂停');
    }
    setOutcome(task, `${nameOf(after)} · 品质 ${target.quality ?? 0}% → ${after.quality}%`);
    return true;
  }

  async function craftTarget(task, chamber, offers) {
    const target = task.catalog.targets.get(task.options.craftTarget);
    const direct = fontKind(offers, 'transfigure_same_gem');
    const sameColor = fontKind(offers, 'transfigure_same_color');
    const color = { support: false, color: target.color };
    const baseCatalog = direct ? await materialOptions(task, { ...color, base: target.id.split(/_of_/i)[0] }) : [];
    const useDirect = Boolean(baseCatalog.length && (pickMaterial(task, baseCatalog) || !sameColor));
    const offer = useDirect ? direct : sameColor;
    if (!offer) return 'skip';
    const catalog = useDirect ? baseCatalog : await materialOptions(task, color);
    const source = await materialFor(task, catalog, useDirect ? '指定的原版主动宝石' : '同色普通主动宝石', chamber, offer);
    await verifyOffer(task, chamber, offer);
    const before = stones;
    await write(task, '/font/preview', { offerIndex: offer.index, skillStoneId: source.id });
    const preview = view.chamber?.pendingPreview;
    if (preview?.skillStoneId !== source.id || preview.offerIndex !== offer.index || !Array.isArray(preview.candidates)) {
      throw new Error('改造预览与所选宝石不一致，请检查圣室');
    }
    const hit = preview.candidates.some(item => item.skillId === target.id);
    const body = hit ? { offerIndex: offer.index, skillStoneId: source.id, chosenSkillId: target.id }
      : { offerIndex: offer.index, cancelPreview: true };
    await write(task, '/font/apply', body, hit ? ['backpackChanged', 'skillStoneChanged'] : []);
    checkChamber(view.chamber);
    const remaining = view.chamber?.remainingFontUses;
    if (!view.chamber || (remaining !== chamber.remainingFontUses - 1 && (hit || remaining !== chamber.remainingFontUses))) {
      throw new Error('未确认改造后的泉水次数，请检查圣室');
    }
    if (!hit) {
      setOutcome(task, `预览未出现 ${target.name}，已取消本次改造`);
      return remaining === chamber.remainingFontUses ? 'skip' : 'used';
    }
    await refreshRunStones(task);
    const rewards = [...stones.values()].filter(stone => stone.skillId === target.id && before.get(stone.id)?.skillId !== target.id);
    if (rewards.length !== 1 || stones.get(source.id)?.skillId === source.skillId) {
      throw new Error('未确认唯一的改造成品，请检查背包和圣室');
    }
    task.crafted++;
    setOutcome(task, `获得 ${target.name} · ${task.crafted}/${task.options.craftQuantity}`);
    return 'used';
  }

  async function useFont(task, chamber) {
    const order = task.options.fontOrder.filter(key => task.options[key]);
    const skipped = new Set();
    while (chamber?.remainingFontUses > 0 && order.length) {
      if (!Array.isArray(chamber.fontOffers)) throw new Error('无法读取神圣之泉工艺列表');
      const offers = chamber.fontOffers.filter(validOffer);
      const experience = offers.find(offer => offer.kind?.type === 'add_experience' && positiveInteger(offer.kind.amount));
      const quality = offers.find(offer => offer.kind?.type === 'add_quality' && positiveInteger(offer.kind.amount));
      const exchange = fontKind(offers, 'exchange_exceptional_support');
      const available = {
        experience, quality, exceptional: hasExceptionalGoal(task) && exchange,
        craft: hasCraftGoal(task) && offers.some(offer => previewKinds.has(offer.kind?.type))
      };
      let used = false;
      for (const key of order) {
        if (skipped.has(key)) continue;
        if (key === 'exceptional' && hasExceptionalGoal(task) && !exchange && offers.some(offer =>
          /exceptional|卓越/i.test(`${offer.kind?.type} ${offer.title}`))) {
          throw new Error('圣室出现未识别的卓越兑换工艺，请在原生界面检查');
        }
        if (!available[key]) continue;
        if (!task.hasFreshStones) await refreshRunStones(task);
        try {
          if (key === 'experience') used = await injectExperience(task, chamber, experience);
          if (key === 'quality') used = await improveQuality(task, chamber, quality);
          if (key === 'exceptional') {
            await exchangeExceptional(task, chamber, exchange);
            used = true;
          }
          if (key === 'craft') {
            used = await craftTarget(task, chamber, offers) === 'used';
            if (!used) skipped.add(key);
          }
        } catch (error) {
          if (!(error instanceof MissingMaterial) || !task.options.skipMissing) throw error;
          setOutcome(task, `${fontNames.get(key)} · ${error.message}，已顺延`);
          skipped.add(key);
        }
        if (used) break;
      }
      if (!used) break;
      chamber = view.chamber;
    }
  }

  async function settle(task) {
    let chamber = view.chamber;
    checkChamber(chamber);
    await useFont(task, chamber);
    while (view.chamber?.remainingKeys > 0) {
      chamber = view.chamber;
      if (!Array.isArray(chamber.chests)) throw new Error('无法识别可开启的宝箱，已保留剩余钥匙');
      const unopened = chamber.chests.filter(item => item.opened === false && Number.isInteger(item.index) && item.index >= 0)
        .sort((a, b) => a.index - b.index);
      const chest = task.options.chestMode === 'whitelist'
        ? chestNames.map(name => unopened.find(item => item.name === name)).find(Boolean) : unopened[0];
      if (!chest) {
        if (task.options.chestMode === 'whitelist') break;
        throw new Error('无法识别可开启的宝箱，已保留剩余钥匙');
      }
      const receipt = await write(task, '/chest/claim', { chestIndex: chest.index },
        ['backpackChanged', 'currencyChanged', 'atlasMapChanged']);
      task.hasFreshStones = false;
      checkChamber(view.chamber);
      const terminal = chamber.remainingKeys === 1 && !view.chamber && !view.activeRun && receipt.chestName === chest.name;
      const confirmed = view.chamber?.remainingKeys === chamber.remainingKeys - 1
        && view.chamber.chests?.some(item => item.index === chest.index && item.opened);
      if ((receipt.chestIndex != null && receipt.chestIndex !== chest.index) || (!confirmed && !terminal)) {
        throw new Error('未确认宝箱结算，已暂停');
      }
      task.chests++;
    }
    if (view.chamber) {
      if (task.options.keepChamber && (view.chamber.remainingKeys || view.chamber.remainingFontUses)) {
        return '圣室还可手动结算，已停止续跑';
      }
      await write(task, '/chamber/finish', {});
      if (view.chamber || view.activeRun) throw new Error('未确认已离开升华圣室，已暂停');
    }
    task.rounds++;
    renderProgress(task);
  }

  function tierIssue(tier) {
    if (!tier) return '请先选择迷宫难度';
    if (!tier.unlocked) return '所选难度尚未解锁';
    if (tier.offeringCurrencyType && Number(tier.offeringOwned) < 1) {
      return `缺少${tier.offeringName || '入场祭品'}`;
    }
    return '';
  }

  async function run(task) {
    let fightingSince = null;
    let lastNativeRefresh = -Infinity;
    let state = await readState(task);
    while (true) {
      assertCurrent(task);
      if (state.chamber) {
        setStatus(`正在结算 · ${state.chamber.tierName || '升华圣室'}`);
        const pause = await settle(task);
        if (pause) return pause;
        fightingSince = null;
        state = view;
        continue;
      }
      if (state.activeRun) {
        fightingSince ??= Date.now();
        const elapsed = Date.now() - fightingSince;
        if (elapsed > 300000) throw new Error('迷宫战斗超过 5 分钟，请检查当前战斗');
        setStatus(`战斗中 · ${state.activeRun.tierName || '帝王迷宫'}`);
        const pollMs = elapsed < 2500 ? 400 : (elapsed < 10000 ? 650 : 1200);
        await delay(pollMs, task.signal);
        state = await readState(task);
        continue;
      }
      if (fightingSince !== null) throw new Error(state.lastFailure || '本轮战斗未进入升华圣室');
      const needExceptional = hasExceptionalGoal(task);
      const needCraft = hasCraftGoal(task);
      if (!task.hasFreshStones && (task.options.experience || task.options.quality || needExceptional || needCraft)) {
        await refreshRunStones(task);
        renderTrainingQueues();
      }
      const canTrain = (task.options.experience && findExperienceTarget(task.options, stones))
        || (task.options.quality && findQualityTarget(task.options));
      if (!needExceptional && !needCraft && !canTrain && task.options.fontOrder.some(key => task.options[key])) {
        if (task.options.craft || task.options.quality) return '当前已达成泉水目标，或背包没有可继续培养的宝石';
        if (task.options.exceptional) return '已达到卓越兑换目标，已停止续跑';
        return task.options.experienceNames.length ? '逐颗队列和名称规则都没有可继续注入的宝石，已停止续跑'
          : '队列中没有可继续注入的宝石，已停止续跑';
      }
      const tier = state.tiers.find(tier => tier.id === task.options.tier);
      const issue = tierIssue(tier);
      if (issue) throw new Error(issue);
      if (!canTrain && (needExceptional || needCraft)) {
        const catalogs = [];
        if (needExceptional && tier.id !== 'normal') catalogs.push(await materialOptions(task, { support: true }));
        if (needCraft) {
          const target = task.catalog.targets.get(task.options.craftTarget);
          catalogs.push(await materialOptions(task, { support: false, color: target.color }));
        }
        if (!catalogs.length) throw new Error('兑换卓越辅助宝石请选择残酷或更高难度');
        if (!catalogs.some(catalog => pickMaterial(task, catalog))
            && !(await purchaseOption(task, catalogs.flat()))) {
          throw new MissingMaterial(task.options.buy
            ? '背包缺少可用工艺材料，没有合适的蜕变石商品或蜕变石不足'
            : '背包缺少可用工艺材料，可开启自动买');
        }
      }
      setStatus(`正在进入 · ${tier.name}`);
      await write(task, '/enter', { tier: tier.id }, ['currencyChanged', 'atlasMapChanged']);
      task.hasFreshStones = false;
      state = view;
      if (!state.activeRun && !state.chamber) throw new Error(state.lastFailure || '未确认已进入迷宫');
      fightingSince = Date.now();
      if (state.activeRun && fightingSince - lastNativeRefresh >= 5000) {
        lastNativeRefresh = fightingSince;
        refreshNative();
      }
    }
  }

  function taskForCharacter() {
    const controller = new AbortController();
    return { character, controller, signal: controller.signal };
  }

  function start(resume = null) {
    return packTasks.run('labyrinth', {
      title: '帝王迷宫', nodes: [status, totals], anchor: panel, cancel: () => stopButton.click()
    }, () => startLabyrinth(resume));
  }

  async function startLabyrinth(resume) {
    if (!character || job || refreshJob) return;
    if (settings.experience && !settings.queue.length && !settings.experienceNames.length) {
      setStatus('请先添加经验目标宝石或名称');
      return;
    }
    if (settings.exceptional && (!settings.targets.length || !positiveInteger(settings.quantity))) {
      setStatus('请至少选择一种卓越目标，并填写有效的每种目标数量');
      return;
    }
    if (settings.quality && ((!settings.qualityQueue.length && !settings.qualityNames.length)
        || !positiveInteger(settings.qualityGoal) || settings.qualityGoal > 20)) {
      setStatus('请添加品质宝石或名称，并填写 1–20 的目标品质');
      return;
    }
    if (settings.craft && (!settings.craftTarget || !positiveInteger(settings.craftQuantity))) {
      setStatus('请选择改造目标，并填写有效的刷取数量');
      return;
    }
    if (!navigator.locks) {
      setStatus('当前浏览器无法锁定迷宫运行，请使用支持 Web Locks 的浏览器');
      return;
    }
    if (resume && (resume !== materialPause || resume.character !== currentCharacter())) return;
    const opts = { ...settings, queue: [...settings.queue], experienceNames: [...settings.experienceNames],
      qualityQueue: [...settings.qualityQueue], qualityNames: [...settings.qualityNames],
      targets: [...settings.targets], fontOrder: [...settings.fontOrder] };
    const task = resume ? { ...resume, ...taskForCharacter(), options: opts }
      : { ...taskForCharacter(), options: opts, rounds: 0, injections: 0, chests: 0, rewards: new Map(), crafted: 0 };
    task.hasFreshStones = false;
    materialPause = null;
    job = task;
    if (task.options.collapseOnStart) {
      for (const detail of panel.querySelectorAll('details')) detail.open = false;
    }
    if (!resume) outcome = null;
    setStatus('正在读取迷宫状态');
    renderProgress(task);
    renderControls();
    try {
      await navigator.locks.request(`idlepoe.lab-workshop.v1.${task.character}`, { ifAvailable: true }, async lock => {
        assertCurrent(task);
        if (!lock) throw new Error('该角色已经在另一个标签页运行迷宫');
        if (task.options.craft) {
          task.catalog = craftCatalog ?? await loadCraftCatalog(task);
          if (!task.catalog.targets.has(task.options.craftTarget)) throw new Error('技能图鉴中找不到所选改造目标');
        }
        setStatus(await run(task));
      });
    } catch (error) {
      if (task.character === character) {
        if (!task.signal.aborted && error instanceof MissingMaterial) materialPause = task;
        setStatus(task.signal.aborted ? '已停止续跑' : `已暂停 · ${error.message}`);
      }
    } finally {
      job = null;
      if (task.character === character) {
        renderProgress(task);
        refreshNative();
      }
      renderControls();
      if (task.character !== character) void refresh(settings.experience || details.open);
    }
  }

  async function refresh(includeStones = false, inspect = false) {
    if (!page || !character || job || refreshJob) return;
    const task = taskForCharacter();
    refreshJob = task;
    setStatus(includeStones ? '正在读取背包宝石' : '正在读取迷宫状态');
    renderControls();
    try {
      await readState(task);
      if (includeStones || details.open || qualityDetails.open || inspect) stones = await readStones(task);
      if (!craftCatalog && (settings.craft || craftDetails.open)) {
        craftCatalog = await loadCraftCatalog(task);
      }
      if (inspect) {
        task.options = settings;
        task.catalog = craftCatalog;
        const report = [];
        if (settings.exceptional) {
          const catalog = await materialOptions(task, { support: true });
          report.push(`卓越 · ${await describeMaterial(task, catalog)}`);
        }
        const target = task.catalog?.targets.get(settings.craftTarget);
        if (settings.craft && target) {
          const catalog = await materialOptions(task, { support: false, color: target.color });
          report.push(`改造 · ${await describeMaterial(task, catalog)}`);
        }
        materialStatus.textContent = report.join('；') || '启用卓越兑换或选择改造目标后可检查材料';
      }
      setStatus('');
    } catch (error) {
      if (!task.signal.aborted && task.character === character) setStatus(error.message);
    } finally {
      if (refreshJob === task) {
        refreshJob = null;
        renderControls();
      }
    }
  }

  async function describeMaterial(task, catalog) {
    const stone = pickMaterial(task, catalog);
    if (stone) return `可用 ${nameOf(stone)}`;
    const item = await purchaseOption(task, catalog);
    return item ? `可用 1 枚蜕变石购买 ${item.name}` : '缺少可用材料';
  }

  function element(tag, text = '', className = '') {
    const node = document.createElement(tag);
    node.textContent = text;
    node.className = className;
    return node;
  }

  function button(label, onClick, variant = 'ant-btn-default') {
    const node = element('button', label, `ant-btn ant-btn-sm ${variant}`);
    node.type = 'button';
    node.addEventListener('click', onClick);
    return node;
  }

  function row() {
    const node = element('div');
    node.style.cssText = 'display:flex;align-items:center;flex-wrap:wrap;gap:8px';
    return node;
  }

  function select(label) {
    const node = element('select', '', 'ant-input ant-input-sm');
    node.style.cssText = 'width:auto;max-width:100%';
    node.setAttribute('aria-label', label);
    return node;
  }

  const panel = element('section', '', 'league-panel fpoe-labyrinth-assistant');
  panel.setAttribute('aria-label', '自动跑迷宫');
  const controls = row();
  const tierSelect = select('续跑难度');
  const startButton = button('自动跑迷宫', () => void start(), 'ant-btn-primary');
  const stopButton = button('停止续跑', () => {
    job?.controller.abort();
    setStatus('正在停止续跑');
    renderControls();
  });
  stopButton.title = '停止后续自动操作，当前战斗仍会继续。';
  const status = element('output', '', 'league-muted');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-label', '自动迷宫进度');
  const buyCheck = choice('buy', '缺材料自动买');
  buyCheck.control.title = '遇到所需泉水工艺且缺材料时，只购买单价 1 枚蜕变石的合适普通宝石，每次买 1 颗。';
  const buyResumeSlot = element('span');
  const buyResumeButton = button('开启自动买并继续', () => {
    if (!materialPause || job || refreshJob || character !== currentCharacter()) return;
    settings.buy = true;
    saveSettings({ keepPause: true });
    void start(materialPause);
  });
  buyResumeSlot.append(buyResumeButton);
  const totals = element('div', '', 'league-muted');
  const details = element('details');
  const expCheck = element('input');
  expCheck.type = 'checkbox';
  const expLabel = element('label');
  expLabel.append(expCheck, ' 启用顺序注入');
  const summary = element('summary', '经验注入队列');
  const experienceTraining = createTrainingQueue({
    queueKey: 'queue', namesKey: 'experienceNames', pickerLabel: '选择背包宝石', queueLabel: '经验注入顺序',
    nameInputLabel: '按名称继续的宝石', namesLabel: '按名称继续的顺序', refreshLabel: '刷新背包宝石',
    eligible: canGainExperience, compare: compareExperience, describe: experienceLabel, verb: '注入',
    help: '先注入逐颗队列，再按名称列表的顺序匹配背包。同名宝石优先注入等级和经验较高的一颗。'
  });
  const exceptionalDetails = element('details');
  exceptionalDetails.style.cssText = 'margin:6px 0';
  const exceptionalSummary = element('summary', '卓越辅助兑换');
  const exceptionalCheck = element('input');
  exceptionalCheck.type = 'checkbox';
  const exceptionalLabel = element('label');
  exceptionalLabel.append(exceptionalCheck, ' 启用卓越兑换');
  const targetChecks = new Map();
  const targetRow = row();
  for (const [id, name] of exceptionalNames) {
    const check = element('input');
    check.type = 'checkbox';
    const label = element('label');
    label.append(check, ` ${name}`);
    targetRow.append(label);
    targetChecks.set(id, check);
    check.addEventListener('change', () => {
      settings.targets = [...targetChecks].filter(([, node]) => node.checked).map(([skillId]) => skillId);
      saveSettings();
      renderControls();
    });
  }
  const quantity = element('input', '', 'ant-input ant-input-sm');
  quantity.type = 'number';
  quantity.min = '1';
  quantity.step = '1';
  quantity.style.width = '5em';
  const quantityLabel = element('label', '每种目标数量 ');
  quantityLabel.append(quantity);
  targetRow.append(quantityLabel);
  const exceptionalHint = element('div', '泉水随机产出赋予、启蒙或增幅，只按实际获得的宝石计入目标。', 'league-muted');
  exceptionalDetails.append(exceptionalSummary, exceptionalLabel, targetRow, exceptionalHint);

  function choice(key, label) {
    const input = element('input');
    input.type = 'checkbox';
    input.addEventListener('change', () => {
      settings[key] = input.checked;
      saveSettings({ keepPause: key === 'buy' });
      renderControls();
    });
    const control = element('label');
    control.append(input, ` ${label}`);
    return { key, input, control };
  }

  function numberSetting(key, label, max) {
    const input = element('input', '', 'ant-input ant-input-sm');
    input.type = 'number';
    input.min = '1';
    if (max) input.max = String(max);
    input.step = '1';
    input.style.width = '5em';
    input.addEventListener('change', () => {
      settings[key] = input.valueAsNumber;
      saveSettings();
    });
    const control = element('label', label + ' ');
    control.append(input);
    return { key, input, control };
  }

  const qualityDetails = element('details');
  const qualityCheck = choice('quality', '启用品质提升');
  const qualitySummary = element('summary', '宝石品质提升');
  const qGoal = numberSetting('qualityGoal', '目标品质 %', 20);
  const qualityTraining = createTrainingQueue({
    queueKey: 'qualityQueue', namesKey: 'qualityNames', pickerLabel: '选择品质宝石', queueLabel: '品质提升顺序',
    nameInputLabel: '按名称继续提升品质的宝石', namesLabel: '品质名称顺序', refreshLabel: '刷新品质宝石',
    eligible: stone => canGainQuality(stone, settings.qualityGoal), compare: compareQuality, verb: '提升品质',
    describe: stone => `${nameOf(stone)} · Lv.${stone.level ?? '?'} · 品质 ${qualityOf(stone)}%`,
    unavailable: stone => qualityOf(stone) >= settings.qualityGoal ? '已达目标品质' : '暂不可提升品质',
    help: '每颗宝石达到上方的目标品质后顺延。先处理逐颗队列，再按名称继续。'
  });
  const qualityRow = row();
  qualityRow.append(qualityCheck.control, qGoal.control);
  qualityDetails.append(qualitySummary, qualityRow, qualityTraining.root);

  const craftDetails = element('details');
  const craftCheck = choice('craft', '启用指定改造');
  const craftSearch = element('input', '', 'ant-input ant-input-sm');
  craftSearch.type = 'search';
  craftSearch.placeholder = '输入名称或其中几个字';
  craftSearch.autocomplete = 'off';
  craftSearch.style.width = 'min(100%, 14em)';
  craftSearch.setAttribute('aria-label', '搜索指定改造宝石');
  const craftSelect = select('选择指定改造宝石');
  craftSelect.id = 'fpoe-labyrinth-craft-target';
  craftSearch.setAttribute('aria-controls', craftSelect.id);
  const craftMatchStatus = element('output', '', 'league-muted');
  craftMatchStatus.setAttribute('role', 'status');
  const cQty = numberSetting('craftQuantity', '改造目标数量');
  const craftRow = row();
  const reloadCatalog = button('刷新改造目录', () => {
    if (job || refreshJob) return;
    craftCatalog = null;
    void refresh();
  });
  craftRow.append(craftSearch, craftSelect, craftMatchStatus, cQty.control, reloadCatalog);
  craftDetails.append(element('summary', '指定改造宝石'), craftCheck.control, craftRow,
    element('div', '只有泉水预览出现指定目标时才确认改造。', 'league-muted'));

  const otherDetails = element('details');
  const skipCheck = choice('skipMissing', '缺材料且无法补货时顺延下一项');
  const improvedCheck = choice('allowImproved', '允许使用练过等级或有品质的普通材料');
  const keepCheck = choice('keepChamber', '圣室有剩余钥匙或泉水时保留给手动操作');
  const collapseCheck = choice('collapseOnStart', '开始后折叠设置');
  const chestSelect = select('开箱方式');
  chestSelect.append(new Option('按位置开箱', 'position'), new Option('只开帝王通货宝匣、命运密匣', 'whitelist'));
  const chestLabel = element('label', '开箱方式 ');
  chestLabel.append(chestSelect);
  const otherRow = row();
  const materialStatus = element('output', '', 'league-muted');
  const inspectButton = button('检查材料', () => void refresh(true, true));
  otherRow.append(chestLabel, skipCheck.control, improvedCheck.control, keepCheck.control,
    collapseCheck.control, inspectButton, materialStatus);
  otherDetails.append(element('summary', '补货与结算选项'), otherRow,
    element('div', '自动离开圣室会放弃剩余钥匙和泉水次数。', 'league-muted'));

  const manualDetails = element('details');
  const availableFonts = element('ul');
  availableFonts.style.cssText = 'margin:4px 0;padding-left:24px';
  const manualButton = button('前往游戏神圣之泉', () => {
    page?.querySelector('.lab-chamber-panel')?.scrollIntoView({ block: 'center' });
  });
  const manualRefresh = button('刷新当前圣室', () => {
    refreshNative();
    void refresh();
  });
  manualDetails.append(element('summary', '当前圣室工艺与手动操作'), manualRefresh, manualButton, availableFonts,
    element('div', '腐化改造的预览、确认和献祭可在游戏神圣之泉操作。', 'league-muted'));
  for (const section of [qualityDetails, craftDetails, otherDetails, manualDetails]) section.style.margin = '6px 0';
  details.append(summary, expLabel, experienceTraining.root);
  details.style.cssText = 'margin-top:8px;padding-top:6px';
  controls.append(tierSelect, startButton, stopButton, buyCheck.control, status, buyResumeSlot);
  packPanel(panel, '帝王迷宫助手', stopButton);
  const fontSections = { experience: details, exceptional: exceptionalDetails, quality: qualityDetails, craft: craftDetails };
  panel.append(controls, totals, otherDetails, manualDetails);
  for (const [key, section] of Object.entries(fontSections)) {
    section.dataset.fontOrder = key;
    const heading = section.querySelector('summary');
    const caption = element('span');
    const moves = element('span');
    moves.style.cssText = 'display:inline-flex;gap:4px;margin-left:8px;vertical-align:middle;white-space:nowrap';
    for (const offset of [-1, 1]) {
      const label = offset < 0 ? '上移' : '下移';
      const move = button(label, event => {
        event.preventDefault();
        event.stopPropagation();
        if (!character || job || refreshJob) return;
        const active = settings.fontOrder.filter(item => settings[item]);
        const neighbor = active[active.indexOf(key) + offset];
        if (!settings[key] || !neighbor) return;
        const order = settings.fontOrder;
        const first = order.indexOf(key);
        const second = order.indexOf(neighbor);
        [order[first], order[second]] = [order[second], order[first]];
        saveSettings();
        renderOrder(false);
        (move.disabled ? moves.querySelector('button:enabled') : move)?.focus();
      });
      move.setAttribute('aria-label', `${fontNames.get(key)}${label}`);
      moves.append(move);
    }
    heading.replaceChildren(caption, moves);
  }

  function setStatus(text) {
    if (status.textContent !== text) status.textContent = text;
  }

  function setOutcome(task, text) {
    outcome = text;
    renderProgress(task);
    renderTrainingQueues();
  }

  function renderProgress(task) {
    if (!task) {
      totals.textContent = '';
      return;
    }
    const progress = [`已结算 ${task.rounds} 场`, `已开 ${task.chests} 箱`, `已注入 ${task.injections} 次`];
    if (task.options.exceptional) {
      for (const [id, name] of exceptionalNames) {
        const count = task.rewards.get(id) ?? 0;
        if (task.options.targets.includes(id)) progress.push(`${name} ${count}/${task.options.quantity}`);
        else if (count) progress.push(`${name} ×${count}`);
      }
    }
    if (task.options.craft) progress.push(`指定改造 ${task.crafted}/${task.options.craftQuantity}`);
    if (outcome) progress.push(outcome);
    totals.textContent = progress.join(' · ');
  }

  function experienceLabel(stone) {
    const exp = canGainExperience(stone) ? ` · ${messages.format(Number(stone.exp) || 0)} / ${messages.format(Number(stone.levelUpExp))} 经验` : '';
    return `${nameOf(stone)} · Lv.${stone.level ?? '?'}${exp}`;
  }

  function createTrainingQueue(config) {
    const { queueKey, namesKey, eligible, compare, describe, verb } = config;
    const root = element('div');
    const picker = select(config.pickerLabel);
    picker.title = `同名且可${verb}的宝石会一起加入队列。`;
    const add = button('加入队列', () => {
      const group = choices().get(picker.value);
      if (group) update(queueKey, [...settings[queueKey], ...group.map(stone => stone.id)]);
    });
    const reload = button(config.refreshLabel, () => void refresh(true));
    const pickRow = row();
    pickRow.style.margin = '6px 0';
    pickRow.append(picker, add, reload);

    const queue = element('ol');
    queue.setAttribute('aria-label', config.queueLabel);
    const names = element('ol');
    names.setAttribute('aria-label', config.namesLabel);
    for (const list of [queue, names]) list.style.cssText = 'margin:0;padding-left:24px';

    const input = element('input', '', 'ant-input ant-input-sm');
    input.setAttribute('aria-label', config.nameInputLabel);
    input.placeholder = '输入完整宝石名称';
    input.autocomplete = 'off';
    input.style.width = 'min(100%, 15em)';
    const suggestions = element('datalist');
    suggestions.id = `fpoe-lab-${namesKey}-suggestions`;
    input.setAttribute('list', suggestions.id);
    const addName = button('按名称继续', () => {
      if (addName.disabled) return;
      const name = input.value;
      input.value = '';
      update(namesKey, [...settings[namesKey], name]);
    });
    const follow = button('跟进队列中的宝石名称', () => update(namesKey, [...settings[namesKey], ...queuedNames()]));
    const nameRow = row();
    nameRow.style.margin = '6px 0';
    nameRow.append(input, suggestions, addName, follow);
    root.append(pickRow, queue, nameRow, names, element('div', config.help, 'league-muted'));

    function update(key, next) {
      if (job || refreshJob || !character || character !== currentCharacter()) return;
      settings[key] = key === namesKey ? uniqueTrainingNames(next) : next;
      if (key === queueKey) {
        const selected = [...settings.queue, ...settings.qualityQueue];
        knownStones = new Map(selected.filter(id => stones?.has(id) || knownStones.has(id))
          .map(id => [id, stones?.get(id) ?? knownStones.get(id)]));
      }
      saveSettings();
      renderControls();
    }

    function queuedNames() {
      return settings[queueKey].map(id => stones?.get(id) ?? knownStones.get(id)).filter(Boolean).map(nameOf);
    }

    function choices() {
      const queued = new Set(settings[queueKey]);
      const groups = new Map();
      for (const stone of stones?.values() ?? []) {
        if (queued.has(stone.id) || !eligible(stone)) continue;
        const name = nameOf(stone);
        if (!groups.has(name)) groups.set(name, []);
        groups.get(name).push(stone);
      }
      for (const group of groups.values()) group.sort(compare);
      return groups;
    }

    function renderAddName() {
      const key = trainingNameKey(input.value);
      addName.disabled = input.disabled || !key || settings[namesKey].some(name => trainingNameKey(name) === key);
    }

    function renderList(list, key, describeEntry, labelAction, locked) {
      const entries = settings[key];
      list.replaceChildren(...entries.map((entry, index) => {
        const item = element('li');
        item.style.margin = '4px 0';
        const line = row();
        line.append(element('span', describeEntry(entry)));
        for (const offset of [-1, 1]) {
          const label = offset < 0 ? '上移' : '下移';
          const neighbor = index + offset;
          const move = button(label, () => {
            const next = [...entries];
            [next[index], next[neighbor]] = [next[neighbor], next[index]];
            update(key, next);
            const buttons = list.children[neighbor]?.querySelectorAll('button');
            const repeated = buttons?.[offset < 0 ? 0 : 1];
            (repeated?.disabled ? buttons[offset < 0 ? 1 : 0] : repeated)?.focus();
          });
          move.setAttribute('aria-label', labelAction(label, entry, index));
          move.disabled = locked || neighbor < 0 || neighbor >= entries.length;
          line.append(move);
        }
        const remove = button('移除', () => update(key, entries.filter(item => item !== entry)));
        remove.setAttribute('aria-label', labelAction('移除', entry, index));
        remove.disabled = locked;
        line.append(remove);
        item.append(line);
        return item;
      }));
    }

    function render(locked) {
      const groups = choices();
      const selected = picker.value;
      const labels = [...groups.keys()].sort((a, b) => a.localeCompare(b, 'zh-CN'));
      const placeholder = stones ? (labels.length ? `选择可${verb}的宝石` : '暂无可添加的宝石') : '请先读取背包';
      picker.replaceChildren(new Option(placeholder, ''), ...labels.map(name => {
        const group = groups.get(name);
        return new Option(group.length === 1 ? describe(group[0]) : `${name} · ${group.length} 颗`, name);
      }));
      if (groups.has(selected)) picker.value = selected;
      picker.disabled = locked || !labels.length;
      add.disabled = picker.disabled || !picker.value;
      reload.disabled = locked;

      renderList(queue, queueKey, id => {
        const stone = stones?.get(id);
        const lastKnown = stone ?? knownStones.get(id);
        const label = lastKnown ? describe(lastKnown) : '已选宝石';
        const suffix = stone ? (eligible(stone) ? '' : ` · ${config.unavailable?.(stone) ?? `暂不可${verb}`}`)
          : (stones ? ' · 背包中找不到' : ' · 等待读取');
        return label + suffix;
      }, (action, _, index) => `${action}第 ${index + 1} 项`, locked);

      const queued = queuedNames();
      const configured = new Set(settings[namesKey].map(trainingNameKey));
      const suggestedNames = uniqueTrainingNames([...queued, ...Array.from(stones?.values() ?? [], nameOf),
        ...exceptionalNames.values(), craftCatalog?.targets.get(settings.craftTarget)?.name]);
      suggestions.replaceChildren(...suggestedNames.map(name => new Option('', name)));
      input.disabled = locked;
      follow.disabled = locked || !queued.some(name => !configured.has(trainingNameKey(name)));
      renderAddName();

      const counts = new Map();
      for (const stone of stones?.values() ?? []) {
        if (!eligible(stone)) continue;
        const key = trainingNameKey(nameOf(stone));
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
      renderList(names, namesKey, name => stones ? `${name} · 背包 ${counts.get(trainingNameKey(name)) ?? 0} 颗可${verb}` : name,
        (action, name) => `${action}名称规则 ${name}`, locked);
    }

    picker.addEventListener('change', () => { add.disabled = !picker.value; });
    input.addEventListener('input', renderAddName);
    input.addEventListener('keydown', event => {
      if (event.key === 'Enter' && !event.isComposing && !addName.disabled) {
        event.preventDefault();
        addName.click();
      }
    });
    return { root, render, clearInput: () => { input.value = ''; } };
  }

  function renderTrainingQueues() {
    const locked = Boolean(job || refreshJob || !character);
    experienceTraining.render(locked);
    qualityTraining.render(locked);
  }

  function renderOrder(locked) {
    const active = settings.fontOrder.filter(key => settings[key]);
    const titles = { experience: '经验注入队列', exceptional: '卓越辅助兑换', quality: '宝石品质提升', craft: '指定改造宝石' };
    // 只移动需要换位的原节点，保留展开状态、输入内容和各队列的事件。
    let before = otherDetails;
    for (const key of [...settings.fontOrder].reverse()) {
      const section = fontSections[key];
      if (section.nextElementSibling !== before) panel.insertBefore(section, before);
      before = section;
      const index = active.indexOf(key);
      const [caption, moves] = section.querySelector('summary').children;
      const [up, down] = moves.children;
      const parts = [index < 0 ? titles[key] : `${index + 1}. ${titles[key]} · 已启用`];
      const queue = key === 'experience' ? settings.queue : key === 'quality' ? settings.qualityQueue : null;
      const names = key === 'experience' ? settings.experienceNames : key === 'quality' ? settings.qualityNames : null;
      if (queue?.length) parts.push(`${queue.length} 颗`);
      if (names?.length) parts.push(`${names.length} 个名称`);
      caption.textContent = parts.join(' · ');
      moves.style.display = index < 0 ? 'none' : 'inline-flex';
      up.disabled = locked || index <= 0;
      down.disabled = locked || index < 0 || index === active.length - 1;
    }
  }

  const searchText = value => value.normalize('NFKC').toLowerCase().replace(/\s+/gu, '');

  function matchingCraftTargets() {
    const query = searchText(craftSearch.value);
    const targets = [...(craftCatalog?.targets.values() ?? [])];
    return targets.filter(target => {
      const name = searchText(target.name);
      let start = 0;
      for (const letter of query) {
        const offset = name.indexOf(letter, start);
        if (offset < 0) return false;
        start = offset + letter.length;
      }
      return true;
    }).sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
  }

  function renderCraftChoices(locked) {
    const matches = matchingCraftTargets();
    const searching = Boolean(craftCatalog && searchText(craftSearch.value));
    const placeholder = searching && !matches.length ? '没有匹配的改造宝石' : '选择指定改造宝石';
    craftSelect.replaceChildren(new Option(placeholder, ''), ...matches.map(target => new Option(target.name, target.id)));
    if (settings.craftTarget && !matches.some(target => target.id === settings.craftTarget)) {
      const selected = craftCatalog?.targets.get(settings.craftTarget);
      const label = selected ? `当前目标 · ${selected.name}` : '上次选择的目标（等待读取或不可用）';
      craftSelect.add(new Option(label, settings.craftTarget));
    }
    craftSelect.value = settings.craftTarget;
    craftSearch.disabled = locked || !craftCatalog;
    craftSelect.disabled = locked;
    craftMatchStatus.textContent = searching ? `${matches.length} 个匹配` : '';
  }

  function renderFontSettings(locked) {
    for (const control of [qualityCheck, craftCheck, buyCheck, skipCheck, improvedCheck, keepCheck, collapseCheck]) {
      control.input.checked = settings[control.key];
      control.input.disabled = locked;
    }
    for (const control of [qGoal, cQty]) {
      control.input.value = settings[control.key];
      control.input.disabled = locked;
    }
    chestSelect.value = settings.chestMode;
    chestSelect.disabled = locked;
    inspectButton.disabled = locked;
    reloadCatalog.disabled = locked;
    manualRefresh.disabled = locked;
    manualButton.disabled = locked || !view?.chamber;

    renderCraftChoices(locked);

    const titles = view?.chamber?.remainingFontUses > 0 ? view.chamber.fontOffers ?? [] : [];
    availableFonts.replaceChildren(...(titles.length ? titles.map(offer => {
      const item = element('li', [offer.title || offer.kind?.type, offer.description].filter(Boolean).join(' · '));
      const nativeOffer = [...page?.querySelectorAll('.lab-font-offer-row') ?? []].find(node =>
        node.querySelector('.lab-font-offer-title')?.textContent.trim() === offer.title);
      if (nativeOffer) item.append(' ', button('在游戏中操作', () => {
        nativeOffer.scrollIntoView({ block: 'center' });
        nativeOffer.querySelector('button:not(:disabled)')?.focus();
      }));
      return item;
    }) : [element('li', '当前没有可用的泉水工艺', 'league-muted')]));
  }

  function renderControls() {
    const locked = Boolean(job || refreshJob);
    const tiers = view?.tiers ?? [];
    if (!tiers.some(tier => tier.id === settings.tier)) {
      settings.tier = tiers.find(tier => !tierIssue(tier))?.id || tiers[0]?.id || settings.tier;
    }
    tierSelect.replaceChildren(...(tiers.length ? tiers.map(tier => {
      const issue = tierIssue(tier);
      return new Option(issue ? `${tier.name}（${issue}）` : tier.name, tier.id);
    }) : [new Option('等待读取迷宫', '')]));
    tierSelect.value = tiers.length ? settings.tier : '';
    tierSelect.disabled = locked || !tiers.length;
    startButton.disabled = locked || !tiers.length || !character;
    stopButton.disabled = !job || job.signal.aborted;
    stopButton.hidden = !job;
    buyResumeSlot.hidden = !materialPause;
    buyResumeButton.disabled = locked || !character;
    buyResumeButton.textContent = settings.buy ? '重试补货并继续' : '开启自动买并继续';
    expCheck.disabled = locked || !character;
    expCheck.checked = settings.experience;
    exceptionalCheck.disabled = locked || !character;
    exceptionalCheck.checked = settings.exceptional;
    for (const [id, check] of targetChecks) {
      check.checked = settings.targets.includes(id);
      check.disabled = locked || !character || !settings.exceptional;
    }
    quantity.value = settings.quantity;
    quantity.disabled = locked || !character || !settings.exceptional;
    renderOrder(locked || !character);
    renderFontSettings(locked || !character);
    renderTrainingQueues();
  }

  tierSelect.addEventListener('change', () => {
    settings.tier = tierSelect.value;
    saveSettings();
  });
  expCheck.addEventListener('change', () => {
    settings.experience = expCheck.checked;
    saveSettings();
    renderControls();
    if (settings.experience && !stones) void refresh(true);
  });
  exceptionalCheck.addEventListener('change', () => {
    settings.exceptional = exceptionalCheck.checked;
    saveSettings();
    renderControls();
  });
  quantity.addEventListener('change', () => {
    settings.quantity = quantity.valueAsNumber;
    saveSettings();
  });
  qGoal.input.addEventListener('change', renderTrainingQueues);
  craftSelect.addEventListener('change', () => {
    settings.craftTarget = craftSelect.value;
    craftSearch.value = '';
    saveSettings();
    renderCraftChoices(Boolean(job || refreshJob || !character));
  });
  craftSearch.addEventListener('input', event => {
    if (!event.isComposing) renderCraftChoices(Boolean(job || refreshJob || !character));
  });
  craftSearch.addEventListener('compositionend', () => renderCraftChoices(Boolean(job || refreshJob || !character)));
  craftSearch.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.isComposing || !searchText(craftSearch.value) || craftSearch.disabled) return;
    event.preventDefault();
    const matches = matchingCraftTargets();
    const query = searchText(craftSearch.value);
    const exact = matches.filter(target => searchText(target.name) === query);
    const target = exact.length === 1 ? exact[0] : (matches.length === 1 ? matches[0] : null);
    if (target) {
      craftSelect.value = target.id;
      craftSelect.dispatchEvent(new Event('change'));
    } else if (matches.length) {
      craftSelect.focus();
    }
  });
  chestSelect.addEventListener('change', () => {
    settings.chestMode = chestSelect.value;
    saveSettings();
  });
  details.addEventListener('toggle', () => {
    if (details.open && !stones) void refresh(true);
  });
  qualityDetails.addEventListener('toggle', () => {
    if (qualityDetails.open && !stones) void refresh(true);
  });
  craftDetails.addEventListener('toggle', () => {
    if (craftDetails.open && !craftCatalog) void refresh();
  });
  manualDetails.addEventListener('toggle', () => {
    if (manualDetails.open && !job) void refresh();
  });

  function scan() {
    scanQueued = false;
    const nextPage = onLabyrinth() ? document.querySelector('.labyrinth-page') : null;
    const entering = nextPage && nextPage !== page;
    page = nextPage;
    const nextCharacter = currentCharacter();
    const switched = nextCharacter !== character;
    if (switched) {
      job?.controller.abort();
      refreshJob?.controller.abort();
      refreshJob = null;
      character = nextCharacter;
      settings = character ? loadSettings(character) : defaultSettings();
      view = null;
      stones = null;
      knownStones = new Map();
      craftCatalog = null;
      craftSearch.value = '';
      experienceTraining.clearInput();
      qualityTraining.clearInput();
      materialPause = null;
      materialStatus.textContent = '';
      outcome = null;
      setStatus('');
      renderProgress(null);
      renderControls();
    }
    if (!page) {
      panel.remove();
      return;
    }
    const header = page.querySelector('header.league-header');
    if (header && header.nextElementSibling !== panel) header.after(panel);
    if (entering || switched) void refresh(settings.experience || details.open);
  }

  function queueScan() {
    if (scanQueued) return;
    scanQueued = true;
    requestAnimationFrame(scan);
  }

  new MutationObserver(queueScan).observe(document.body, { childList: true, subtree: true });
  addEventListener('popstate', queueScan);
  addEventListener('storage', queueScan);
  window.PubSub?.subscribe?.('characterChanged', queueScan);
  renderControls();
  scan();
})();
} catch (error) {
  console.error('[玩法整合包] FPOE 帝王迷宫助手 初始化失败', error);
}

// FPOE圣所助手.user.js · 1.0.0
try {
// 1.0.0 先续开下一场再清理上一场遗物。常规遗物按命中一条、命中两条分别选择词缀和形状，可要求两组同时命中。
(() => {
  'use strict';

  const api = '/api/sanctum';
  const pollMs = 4000;
  const rateLimitDelays = [5000, 15000, 30000];
  const historyLimit = 100;
  const rewardRanks = new Map([
    '角色经验', '未知的命运卡', '卡兰德的魔镜', '辛格拉的发辫', '破溃宝珠', '崇神石', '神圣石',
    '崇高石', '无常瓦尔宝珠', '远古石', '剥离石', '加密崇高石', '混沌石', '改造石',
    '倒映薄雾',
    '玻璃弹珠', '宝石匠的棱镜', '重铸石', '瓦尔宝珠', '后悔石', '富豪石', '链结石', '点金石',
    '工匠石', '幻色石', '增幅石', '机会石', '蜕变石', '护甲片', '磨刀石', '传送卷轴', '智慧卷轴',
    '其他通货', '传奇装备', '其他命运卡', '其他奖励', '传奇遗物', '常规遗物', '禁域典籍'
  ].map((name, index) => [name, index]));
  const starredRewards = new Set(['卡兰德的魔镜', '辛格拉的发辫', '原初之罪']);
  const rewardKindRanks = new Map([
    ['unique', '传奇装备'], ['tome', '禁域典籍'], ['divinationCard', '其他命运卡'],
    ['currency', '其他通货'], ['exp', '角色经验']
  ]);
  const successfulOutcomes = new Set(['completed', 'lycia_phase2_completed', 'completed_phase2']);
  const outcomes = {
    resolve_depleted: '坚毅耗尽', player_died: '角色阵亡', died: '角色阵亡', abandoned: '已放弃圣所'
  };
  const resourceHelp = {
    坚毅: '圣所的耐久。普通房间受到打击等影响时会损失坚毅，降到 0 就结束本场。超越之境的天灾先驱利西亚阶段按角色生命判定。',
    启迪: '额外的缓冲。通常先用启迪吸收坚毅损失，启迪用完后才扣坚毅。遗物、恩赐和契约可改变启迪。',
    耀金币: '本场圣所内的货币，可向狄薇妮雅购买恩赐等商品。普通余额随本场结束清空，初始荣冠可在击败天灾先驱利西亚时按词缀转化剩余金币。'
  };
  // Regular PoE relic spawn pool, with FPOE wording where verified on an item.
  const regularRelicEffects = new Map([
    ['SanctumMaximumResolve', '最大坚毅 #'],
    ['SanctumMaximumResolvePercent', '最大坚毅提高 #%'],
    ['SanctumMaximumResolveOnBossKill', '击败首领时获得 # 最大坚毅'],
    ['SanctumMaximumResolveOnFountainUse', '使用圣泉时获得 # 最大坚毅'],
    ['SanctumResolveRecovery', '坚毅恢复量提高 #%'],
    ['SanctumResolveOnRoomComplete', '每完成一个房间恢复 # 点坚毅'],
    ['SanctumResolveOnBossKill', '击败首领时恢复 # 点坚毅'],
    ['SanctumResolveOnFountainUse', '使用圣泉时恢复 # 点坚毅'],
    ['SanctumStartingShield', '进入禁忌圣所时获得 # 启迪'],
    ['SanctumShieldAtStartOfFloor', '每层开始时获得 # 启迪'],
    ['SanctumShieldOnGainingAffliction', '获得苦痛时获得 # 启迪'],
    ['SanctumAvoidAfflictionChance', '有 #% 几率避免承受次要苦痛'],
    ['SanctumStartingGold', '进入禁忌圣所时携带 # 耀金币'],
    ['SanctumGoldOnRoomCompletion', '每完成一个房间获得 # 耀金币'],
    ['SanctumMonstersDoubleGoldChance', '怪物有 #% 几率掉落双倍耀金币'],
    ['SanctumChestDoubleGoldChance', '宝箱有 #% 几率掉落双倍耀金币'],
    ['SanctumMerchantReducedCosts', '商人售价降低 #%'],
    ['SanctumMerchantExtraOptions', '商人额外提供 # 件商品'],
    ['SanctumRevealExtraRoomEachFloor', '圣所地图额外揭示 # 个房间'],
    ['SanctumRelicQuantity', '圣所怪物掉落遗物的数量提高 #%'],
    ['SanctumMonstersIncreasedDamageTaken', '圣所怪物承受的伤害提高 #%'],
    ['SanctumGuardsIncreasedDamageTaken', '守卫承受的伤害提高 #%'],
    ['SanctumBossIncreasedDamageTaken', '首领承受的伤害提高 #%'],
    ['SanctumMonstersReducedDamage', '圣所怪物造成的坚毅损失降低 #%'],
    ['SanctumGuardsReducedDamage', '守卫造成的坚毅损失降低 #%'],
    ['SanctumBossReducedDamage', '首领造成的坚毅损失降低 #%'],
    ['SanctumAvoidResolveLossFromMeleeHitChance', '被近战击中时避免失去坚毅的几率提高 #%'],
    ['SanctumAvoidResolveLossFromProjectileHitChance', '被投射物击中时避免失去坚毅的几率提高 #%'],
    ['SanctumAvoidResolveIfHitRecently', '近期被击中过时有 #% 几率避免失去坚毅'],
    ['SanctumResolveReductionBasedOnArmour', '坚毅缓阻按护甲的额外 #% 计算'],
    ['SanctumResolveReductionDoubledChance', '被击中时有 #% 几率使坚毅缓阻翻倍'],
    ['SanctumIncreasedResolveAegis', '坚毅护盾吸收上限提高 #%'],
    ['SanctumResolveAegisFasterRecovery', '坚毅护盾恢复速度提高 #%']
  ]);
  const legendaryRelics = new Map([
    ['the_hour_of_divinity', { name: '神圣之刻', minTomeLevel: 68, challengeText: '无法获得恩赐', rewardText: '通关时随机复制至多 2 项贡品' }],
    ['the_blood_of_innocence', { name: '纯净之血', minTomeLevel: 68, challengeText: '天灾先驱利西亚伤害总增 50%，承伤总降 50%', guaranteedDrop: '珠宝【恐惧之平衡】（三词缀）' }],
    ['the_gilded_chalice', { name: '镀金圣杯', minTomeLevel: 75, challengeText: '无法获得启迪或恢复坚毅', rewardText: '通关时随机复制至多 4 项贡品' }],
    ['the_chains_of_castigation', { name: '苦刑之链', minTomeLevel: 75, challengeText: '圣所地图隐藏房间信息', guaranteedDrop: '头盔【禁域面容】' }],
    ['the_second_sacrament', { name: '第二圣誓', minTomeLevel: 83, challengeText: '天灾先驱利西亚伤害翻倍，承伤总降 75%', guaranteedDrop: '法杖【命运之风】' }],
    ['the_night_lamp', { name: '黑夜明灯', minTomeLevel: 68, challengeText: '移除坚毅缓阻、避免失去坚毅几率和坚毅护盾', rewardText: '击败天灾先驱利西亚后多掉 1 本同级典籍' }],
    ['the_first_crest', { name: '初始荣冠', minTomeLevel: 68, challengeText: '击败天灾先驱利西亚时消耗剩余耀金币', rewardText: '按实例词缀转化为经验、常规遗物或污秽通货' }],
    ['the_broken_censer', { name: '残破香炉', minTomeLevel: 75, challengeText: '圣所地图隐藏房间信息', rewardText: '击败天灾先驱利西亚后多掉 2 本典籍' }],
    ['the_power_and_the_promise', { name: '力量与誓言', minTomeLevel: 80, challengeText: '无法获得启迪或恢复坚毅', guaranteedDrop: '项链【永恒诅咒】' }],
    ['the_original_scripture', { name: '原初经书', minTomeLevel: 83, challengeText: '无法获得启迪，坚毅上限为 1', guaranteedDrop: '戒指【原初之罪】' }]
  ]);
  const legendaryRelicKeys = new Map([...legendaryRelics].map(([key, relic]) => [relic.name, key]));
  let page = null;
  let id = null;
  let state = null;
  let operation = null;
  let refreshJob = null;
  let cooldownUntil = 0;
  let scanQueued = false;
  let discardRules = defaultDiscardRules();
  let runHistory = emptyRunHistory();
  let statsSaveFailed = false;
  let selectedRun = null;
  let selectedTomeLevel = null;
  let renderedTomeOptions = '';
  let pendingCleanup = null;
  const seenRelicEffects = new Map();

  const characterId = () => localStorage.getItem('character_id');
  const onSanctum = () => /^\/sanctum\/?$/.test(location.pathname);
  const delay = (ms, signal, waitingJob) => new Promise(resolve => {
    if (signal?.aborted) return resolve();
    const finish = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', finish);
      if (waitingJob) waitingJob.wake = null;
      resolve();
    };
    const timer = setTimeout(finish, ms);
    if (waitingJob) waitingJob.wake = finish;
    signal?.addEventListener('abort', finish, { once: true });
  });

  function isCurrentCharacter(character) {
    return Boolean(character && character === id && character === characterId());
  }

  function canRefresh(character) {
    return isCurrentCharacter(character) && (onSanctum() || Boolean(state?.activeRun));
  }

  function rateLimitDelay(response, attempt) {
    const retryAfter = (response.headers.get('Retry-After') || '').trim();
    if (retryAfter) {
      const seconds = Number(retryAfter);
      const waitMs = Number.isFinite(seconds) ? Math.ceil(seconds * 1000) : Date.parse(retryAfter) - Date.now();
      if (Number.isFinite(waitMs) && waitMs > 0) return waitMs + 1000;
    }
    return rateLimitDelays[Math.min(attempt, rateLimitDelays.length - 1)];
  }

  async function waitForCooldown(job) {
    const signal = job.controller?.signal;
    while (cooldownUntil > Date.now()) {
      assertRunning(job);
      await delay(Math.min(cooldownUntil - Date.now(), 2147483647), signal);
    }
  }

  async function request(job, endpoint = '', body) {
    const output = job.kind === 'run' || job.kind === 'refresh' ? status : lockerStatus;
    let retryMessage = '';
    let previousMessage = '';
    const serializedBody = body ? JSON.stringify(body) : undefined;
    try {
      for (let attempt = 0; ; attempt++) {
        await waitForCooldown(job);
        assertRunning(job);
        const token = localStorage.getItem('token');
        if (!token) throw new Error('请先登录并选择角色');
        const headers = { Authorization: `Bearer ${token}`, CharacterId: job.character };
        const options = { headers, cache: 'no-store', signal: AbortSignal.timeout(15000) };
        if (serializedBody) {
          headers['Content-Type'] = 'application/json';
          options.method = 'POST';
          options.body = serializedBody;
        }
        const response = await fetch(api + endpoint, options);
        if (response.status === 429) {
          const waitMs = rateLimitDelay(response, attempt);
          cooldownUntil = Math.max(cooldownUntil, Date.now() + waitMs);
          assertRunning(job);
          if (attempt === rateLimitDelays.length) throw new Error('圣所请求触发限流（429），已达到重试上限');
          if (!retryMessage) previousMessage = output.textContent;
          retryMessage = `圣所请求限流（429），等待 ${Math.ceil((cooldownUntil - Date.now()) / 1000)} 秒后重试`;
          output.textContent = retryMessage;
          continue;
        }
        const result = await response.json().catch(() => null);
        if (!response.ok || !result?.success) {
          throw new Error(result?.message || `圣所接口请求失败（HTTP ${response.status}）`);
        }
        if (!Number.isSafeInteger(result.data?.revision) || !Array.isArray(result.data?.tomes)
            || !Array.isArray(result.data?.relicLocker) || !Array.isArray(result.data?.altar?.placed)
            || !Object.hasOwn(result.data.altar, 'uniqueRelic') || !Object.hasOwn(result.data, 'activeRun')) {
          throw new Error('无法确认圣所状态，请刷新页面');
        }
        return { data: result.data, receivedAt: Date.parse(response.headers.get('date')) || Date.now() };
      }
    } finally {
      if (retryMessage && isCurrentCharacter(job.character) && output.textContent === retryMessage) output.textContent = previousMessage;
    }
  }

  function publish(character, topics) {
    if (isCurrentCharacter(character)) topics.forEach(topic => window.PubSub?.publish?.(topic));
  }

  function applyState(character, next, openedAt) {
    if (!isCurrentCharacter(character)) return;
    const previous = state;
    state = next;
    recordStats(character, next, openedAt);
    if (next.activeRun) pendingCleanup = null;
    const settlement = settlementKey(next);
    if (previous && settlement && settlementKey(previous) !== settlement
        && next.lastRunSummary.finishedAt !== previous.lastRunSummary?.finishedAt && cleanupEnabled()) {
      pendingCleanup = settlement;
    }
    render();
    if (pendingCleanup && !operation) queueMicrotask(startPendingCleanup);
  }

  function tomes() {
    return (state?.tomes || []).filter(tome => tome.count > 0)
      .sort((first, second) => second.areaLevel - first.areaLevel);
  }

  async function refresh(character) {
    if (!canRefresh(character) || operation || refreshJob) return;
    const job = { kind: 'refresh', character, controller: new AbortController() };
    refreshJob = job;
    try {
      const { data: next } = await request(job);
      if (refreshJob === job && canRefresh(character)) applyState(character, next);
    } catch (error) {
      if (refreshJob === job && canRefresh(character)) status.textContent = error.message;
    } finally {
      if (refreshJob === job) refreshJob = null;
    }
  }

  function stopJob(job) {
    job.stop = true;
    job.controller.abort();
  }

  function cancelRefresh() {
    if (refreshJob) stopJob(refreshJob);
    refreshJob = null;
  }

  function assertRunning(job) {
    if (job.stop || !isCurrentCharacter(job.character) || (job.kind === 'refresh' && !canRefresh(job.character))) {
      throw new Error('已停止后续操作');
    }
  }

  async function read(job) {
    assertRunning(job);
    const { data: next } = await request(job);
    assertRunning(job);
    applyState(job.character, next);
    return next;
  }

  async function write(job, endpoint, body) {
    assertRunning(job);
    const { data: next, receivedAt } = await request(job, endpoint, body);
    applyState(job.character, next, endpoint === '/enter' ? receivedAt : null);
    return next;
  }

  function runCount(data) {
    const count = data.stats?.runsStarted;
    if (!Number.isSafeInteger(count)) throw new Error('无法确认圣所开场次数');
    return count;
  }

  const statsKey = character => `fpoe-sanctum:stats:${character}`;

  function emptyRewardStats() {
    return { runs: 0, totals: {} };
  }

  function emptyRunHistory() {
    return { runs: [], pending: null, rewardStats: emptyRewardStats() };
  }

  function addRewardTotal(rewardStats, kind, name, rarity, amount) {
    if (typeof name !== 'string' || !name || !Number.isFinite(amount) || amount <= 0) return;
    const key = JSON.stringify([kind, kind === 'exp' ? '角色经验' : name, Number(rarity) || null]);
    rewardStats.totals[key] = (rewardStats.totals[key] ?? 0) + amount;
  }

  function migrateRunRewards(history) {
    history.rewardStats ??= emptyRewardStats();
    for (const run of history.runs) {
      const { rewards } = run;
      delete run.rewards;
      if (!Array.isArray(rewards)) continue;
      history.rewardStats.runs++;
      for (const reward of rewards) {
        let kind;
        let rarity;
        try {
          [kind, , rarity] = JSON.parse(reward.key);
        } catch {
          // Older unclassified rewards can still be aggregated by name.
        }
        addRewardTotal(history.rewardStats, kind, reward?.name, rarity, reward?.amount);
      }
    }
  }

  function saveRunHistory(character, history) {
    try {
      localStorage.setItem(statsKey(character), JSON.stringify(history));
      statsSaveFailed = false;
    } catch {
      statsSaveFailed = true;
    }
  }

  function loadRunHistory(character) {
    if (character) {
      try {
        const saved = JSON.parse(localStorage.getItem(statsKey(character)));
        if (Array.isArray(saved?.runs)) {
          const needsMigration = !saved.rewardStats || saved.runs.some(run => Object.hasOwn(run, 'rewards'));
          if (needsMigration) migrateRunRewards(saved);
          if (needsMigration || saved.runs.length > historyLimit) {
            saved.runs = saved.runs.slice(0, historyLimit);
            saveRunHistory(character, saved);
          }
          return saved;
        }
      } catch {
        // Unavailable storage does not affect the current run.
      }
    }
    return emptyRunHistory();
  }

  function progressSnapshot(run) {
    const effects = [];
    for (const [label, group] of [['恩赐', run.boons], ['苦痛', run.afflictions], ['契约', run.pacts]]) {
      for (const effect of Array.isArray(group) ? group : []) {
        const name = typeof effect === 'string' ? effect : effect?.name || effect?.title || effect?.id;
        if (name) effects.push({
          type: effect?.isMajor && label !== '契约' ? `主要${label}` : label,
          name,
          description: effect?.description || effect?.summary || ''
        });
      }
    }
    const { floor, resolve, maxResolve, inspiration, maxInspiration, aureus, immediateRewardsCount } = run;
    return { floor, resolve, maxResolve, inspiration, maxInspiration, aureus, immediateRewardsCount, effects };
  }

  function recordSettlementRewards(rewardStats, items) {
    if (!Array.isArray(items)) return;
    rewardStats.runs++;
    for (const item of items) {
      if (typeof item?.name !== 'string' || !item.name || !Number.isFinite(item.count) || item.count <= 0) continue;
      const experience = item.itemKind === 'exp' && item.name.match(/\+\s*(\d[\d,，]*)/);
      const amount = experience ? Number(experience[1].replace(/[,，]/g, '')) : item.count;
      addRewardTotal(rewardStats, item.itemKind, item.name, item.rarity, amount);
    }
  }

  function settlementRewardRank({ key, name }) {
    const namedRank = rewardRanks.get(name);
    if (namedRank !== undefined) return namedRank;
    try {
      const [kind, , rarity] = JSON.parse(key);
      const category = kind === 'relic'
        ? (Number(rarity) === 4 ? '传奇遗物' : '常规遗物') : rewardKindRanks.get(kind);
      if (category) return rewardRanks.get(category);
    } catch {
      // An unrecognized reward still appears in the table.
    }
    return rewardRanks.get('其他奖励');
  }

  function sortSettlementRewards(rewards) {
    const ranked = Array.from(rewards, reward => ({ reward, rank: settlementRewardRank(reward) }));
    ranked.sort((first, second) => first.rank - second.rank || first.reward.name.localeCompare(second.reward.name, 'zh-CN'));
    return ranked.map(entry => entry.reward);
  }

  function recordStats(character, data, openedAt) {
    const number = data.stats?.runsStarted;
    if (!Number.isSafeInteger(number)) return;
    const saved = statsSaveFailed ? runHistory : loadRunHistory(character);
    const { activeRun, lastRunSummary: summary, revision } = data;
    const pending = saved.pending?.number === number ? saved.pending : null;
    const latest = saved.runs[0];
    runHistory = saved;

    if (activeRun) {
      if (latest?.number >= number || (pending?.revision > revision && !openedAt)) return;
      const snapshot = progressSnapshot(activeRun);
      saved.pending = {
        number, revision, openedAt: pending?.openedAt ?? openedAt ?? null,
        initial: pending?.initial ?? snapshot, last: snapshot
      };
    } else {
      if (!summary?.finishedAt || !summary.outcome || latest?.number >= number || saved.pending?.number > number) return;
      const finishedAt = Number(summary.finishedAt) * 1000;
      const startedAt = pending?.openedAt ?? openedAt;
      const duration = Number.isFinite(startedAt) && Number.isFinite(finishedAt) && finishedAt >= startedAt
        ? finishedAt - startedAt : null;
      recordSettlementRewards(saved.rewardStats, summary.rewardItems);
      saved.runs = [{
        number, finishedAt, duration, outcome: summary.outcome, level: summary.areaLevel,
        initial: pending?.initial, last: pending?.last
      }, ...saved.runs].slice(0, historyLimit);
      saved.pending = null;
    }
    saveRunHistory(character, saved);
  }

  async function runSanctum(job) {
    let data = await read(job);
    let expectedStarts = runCount(data);
    const hadActiveRun = Boolean(data.activeRun);
    let lastFinishedAt = data.lastRunSummary?.finishedAt;
    const initialRelic = data.altar.uniqueRelic;
    const initialLevel = selectedTomeLevel;
    if (!data.activeRun && !data.tomes.some(tome => tome.areaLevel === initialLevel && tome.count > 0)) {
      throw new Error('该等级的禁域典籍已用完');
    }
    if (!data.activeRun && initialRelic) {
      if (initialLevel < Number(initialRelic.minTomeLevel || 0)) {
        throw new Error(`祭坛上的传奇遗物需要至少 Lv.${initialRelic.minTomeLevel} 的禁域典籍`);
      }
      if (!discardRules.use.has(legendaryRuleKey(initialRelic.uniqueId, initialRelic.name))
          && !window.confirm(`第一场会消耗祭坛上的传奇遗物「${initialRelic.name}」。继续自动跑圣所？`)) return '已取消';
    }

    if (!data.strategy || typeof data.strategy.autoAdvance !== 'boolean') throw new Error('无法确认圣所策略');
    if (!data.strategy.autoAdvance) {
      data = await write(job, '/strategy', {
        revision: data.revision, strategy: { ...data.strategy, autoAdvance: true }
      });
      publish(job.character, ['sanctumChanged']);
    }

    let completed = 0;
    let settled = null;
    for (let finished = 0; ; finished++) {
      assertRunning(job);
      if (runCount(data) !== expectedStarts) throw new Error('开场记录已变化，请重新启动');
      if (!data.strategy?.autoAdvance) throw new Error('游戏内自动推进已关闭');
      if (!data.activeRun && !(finished === 0 && hadActiveRun)) {
        const level = selectedTomeLevel;
        if (!data.tomes.some(tome => tome.areaLevel === level && tome.count > 0)) {
          if (settled) await cleanSettlement(job, settled, data);
          return `已结算 ${finished} 场，通关 ${completed} 场。${level ? `Lv.${level} ` : ''}禁域典籍已用完`;
        }
        if (data.altar.uniqueRelic && (finished > 0 || data.altar.uniqueRelic.id !== initialRelic?.id)) {
          throw new Error('传奇遗物槽已变化，请确认后重新启动');
        }
        if (data.altar.uniqueRelic && level < Number(data.altar.uniqueRelic.minTomeLevel || 0)) {
          throw new Error(`祭坛上的传奇遗物需要至少 Lv.${data.altar.uniqueRelic.minTomeLevel} 的禁域典籍`);
        }
        status.textContent = `正在开启第 ${finished + 1} 场 · 已通关 ${completed} 场`;
        data = await placeSelectedRelic(job, data, level);
        const requestId = Array.from(crypto.getRandomValues(new Uint8Array(12)),
          byte => byte.toString(16).padStart(2, '0')).join('');
        data = await write(job, '/enter', { revision: data.revision, areaLevel: level, requestId });
        expectedStarts++;
        publish(job.character, ['sanctumChanged', 'atlasMapChanged']);
        if (settled && data.activeRun) {
          if (runCount(data) !== expectedStarts) throw new Error('开场记录已变化，请重新启动');
          status.textContent = `第 ${finished + 1} 场已开启 · 已通关 ${completed} 场`;
          data = await cleanSettlement(job, settled, data);
        }
        settled = null;
      } else if (data.activeRun && finished === 0 && !data.inAtlasSession) {
        data = await write(job, '/resume', { revision: data.revision });
        publish(job.character, ['sanctumChanged', 'atlasMapChanged']);
      }

      while (data.activeRun) {
        assertRunning(job);
        if (runCount(data) !== expectedStarts) throw new Error('开场记录已变化，请重新启动');
        if (!data.strategy?.autoAdvance) throw new Error('游戏内自动推进已关闭');
        const run = data.activeRun;
        const awaiting = run.phase === 'awaiting_decision';
        if (!data.inAtlasSession && !awaiting) throw new Error('当前圣所已暂离');
        status.textContent = `第 ${finished + 1} 场 · 已通关 ${completed} 场 · 第 ${run.floor ?? '？'} 层${awaiting ? ' · 等待抉择，可在原界面处理' : ''}`;
        // 原版状态通知可提前唤醒。末层和超越之境缩短兜底轮询，不打断限流等待。
        const wait = awaiting ? pollMs : run.floor >= 4 || run.inLyciaPhase2 ? 1000 : 2000;
        await delay(wait, job.controller.signal, job);
        data = await read(job);
      }

      if (runCount(data) !== expectedStarts) throw new Error('开场记录已变化，请重新启动');
      publish(job.character, ['sanctumChanged', 'atlasMapChanged', 'backpackChanged', 'currencyChanged']);
      const summary = data.lastRunSummary;
      const outcome = summary?.finishedAt && summary.finishedAt !== lastFinishedAt ? summary.outcome : undefined;
      if (outcome && pendingCleanup && pendingCleanup === settlementKey(data)) {
        settled = data;
        pendingCleanup = null;
      }
      if (successfulOutcomes.has(outcome)) {
        completed++;
      } else if (outcome === 'abandoned' || !Object.hasOwn(outcomes, outcome)) {
        if (settled) await cleanSettlement(job, settled, data);
        return `${outcomes[outcome] || '本场未确认结算'}，续跑已停止。已通关 ${completed} 场`;
      }
      lastFinishedAt = summary.finishedAt;
    }
  }

  function lockerRelics(data) {
    const placed = data.altar.placed.map(entry => entry.relic?.id);
    if (data.altar.uniqueRelic) placed.push(data.altar.uniqueRelic.id);
    if (placed.some(relicId => !relicId) || data.relicLocker.some(relic => !relic?.id)) {
      throw new Error('无法核对祭坛和遗物箱，请刷新后重试');
    }
    const protectedIds = new Set(placed);
    return data.relicLocker.filter(relic => !protectedIds.has(relic.id));
  }

  async function placeSelectedRelic(job, data, level) {
    if (data.altar.uniqueRelic || !discardRules.use.size) return data;
    const relic = lockerRelics(data).find(item => item.uniqueId
      && discardRules.use.has(legendaryRuleKey(item.uniqueId, item.name))
      && level >= Number(item.minTomeLevel || 0));
    if (!relic) return data;
    status.textContent = `正在放入传奇遗物「${relic.name}」`;
    const next = await write(job, '/altar/place', { revision: data.revision, relicId: relic.id });
    if (next.altar.uniqueRelic?.id !== relic.id || next.activeRun || runCount(next) !== runCount(data)) {
      throw new Error('未确认传奇遗物已放入祭坛，续跑已停止');
    }
    publish(job.character, ['sanctumChanged']);
    return next;
  }

  function defaultDiscardRules() {
    return {
      regular: false, requireBoth: false,
      groups: [1, 2].map(minimum => ({ minimum, effects: new Map(), shapes: new Set() })),
      uniques: new Map(), use: new Map()
    };
  }

  const discardRulesKey = character => `fpoe-sanctum:discard:${character}`;

  function legendaryRuleKey(uniqueId, name) {
    const key = String(uniqueId ?? '');
    return legendaryRelics.has(key) ? key : legendaryRelicKeys.get(name) ?? key;
  }

  function loadDiscardRules(character) {
    const rules = defaultDiscardRules();
    if (!character) return rules;
    try {
      const saved = JSON.parse(localStorage.getItem(discardRulesKey(character)));
      if (!saved) return rules;
      rules.regular = saved.regular === true;
      rules.requireBoth = saved.requireBoth === true;
      const legacyIndex = saved.minimumEffects === 2 ? 1 : 0;
      for (const [index, group] of rules.groups.entries()) {
        const source = saved.groups ? saved.groups[index] : index === legacyIndex ? saved : null;
        if (!source) continue;
        for (const entry of source.effects ?? []) {
          if (Array.isArray(entry) && typeof entry[0] === 'string' && typeof entry[1] === 'string') {
            group.effects.set(entry[0], entry[1]);
          }
        }
        for (const shape of source.shapes ?? []) {
          if (typeof shape === 'string' && /^[1-9]\d*×[1-9]\d*$/.test(shape)) group.shapes.add(shape);
        }
      }
      for (const field of ['uniques', 'use']) {
        if (!Array.isArray(saved[field])) continue;
        for (const entry of saved[field]) {
          if (Array.isArray(entry) && typeof entry[0] === 'string' && typeof entry[1] === 'string') {
            rules[field].set(legendaryRuleKey(entry[0], entry[1]), entry[1]);
          }
        }
      }
    } catch {
      return defaultDiscardRules();
    }
    return rules;
  }

  function saveDiscardRules() {
    if (!onSanctum() || !isCurrentCharacter(id)) return;
    const { regular, requireBoth, groups, uniques, use } = discardRules;
    try {
      localStorage.setItem(discardRulesKey(id), JSON.stringify({
        regular, requireBoth, uniques: [...uniques], use: [...use],
        groups: groups.map(group => ({ effects: [...group.effects], shapes: [...group.shapes] }))
      }));
    } catch {
      lockerStatus.textContent = '规则已应用到当前页面，浏览器未能保存';
    }
  }

  function effectKey(affix) {
    return typeof affix?.id === 'string' ? affix.id.replace(/\d+$/, '') : '';
  }

  function relicEffectValues(relic) {
    if (!Array.isArray(relic.affixes)) return null;
    const values = new Map();
    for (const affix of relic.affixes) {
      const key = effectKey(affix);
      if (!regularRelicEffects.has(key) || values.has(key) || typeof affix.text !== 'string') return null;
      const text = affix.text.replace(/\s/g, '').replace(/−/g, '-');
      const numbers = text.match(/[+-]?\d+(?:\.\d+)?/g) ?? [];
      if (!text || numbers.length > 1) return null;
      const amount = numbers.length ? Number(numbers[0]) : null;
      if (amount !== null && (!Number.isFinite(amount) || amount < 0)) return null;
      values.set(key, { pattern: numbers.length ? text.replace(numbers[0], '#') : text, amount });
    }
    return values;
  }

  function upgradesAltarRelic(relic, placed) {
    if (!Number.isInteger(relic.width) || relic.width < 1 || !Number.isInteger(relic.height) || relic.height < 1) return false;
    const candidate = relicEffectValues(relic);
    if (!candidate?.size) return false;
    return placed.some(({ relic: equipped }) => {
      if (!equipped || equipped.uniqueId || equipped.width !== relic.width || equipped.height !== relic.height) return false;
      const current = relicEffectValues(equipped);
      if (!current || candidate.size < current.size) return false;
      let improved = false;
      for (const [key, effect] of current) {
        const replacement = candidate.get(key);
        if (!replacement || replacement.pattern !== effect.pattern || (replacement.amount ?? 0) < (effect.amount ?? 0)) return false;
        if ((replacement.amount ?? 0) > (effect.amount ?? 0)) improved = true;
      }
      return improved || [...candidate].some(([key, effect]) => !current.has(key) && (effect.amount === null || effect.amount > 0));
    });
  }

  function relicShape({ width, height }) {
    return Number.isInteger(width) && width > 0 && Number.isInteger(height) && height > 0
      ? `${width}×${height}` : '';
  }

  function ruleWarning({ groups: [single, double], requireBoth }) {
    if ((single.shapes.size && !single.effects.size) || (double.shapes.size && !double.effects.size)) {
      return '已限制形状的组还需要选择词缀，或点「不限」清除形状。';
    }
    if (double.effects.size === 1) return '「命中两条」至少需要选两种不同词缀。';
    if (requireBoth && (!single.effects.size || !double.effects.size)) return '同时命中需要两组都选好词缀。';
    if (requireBoth && single.shapes.size && double.shapes.size
      && ![...single.shapes].some(shape => double.shapes.has(shape))) return '两组没有共同形状。';
    if (requireBoth && ![...single.effects.keys()].some(key => double.effects.has(key))) {
      return '两组没有共同词缀，只有两条词缀的遗物无法同时命中。';
    }
    return '';
  }

  function matchesGroup(group, keys, shape) {
    if (group.shapes.size && !group.shapes.has(shape)) return false;
    let hits = 0;
    for (const key of keys) {
      if (group.effects.has(key) && ++hits >= group.minimum) return true;
    }
    return false;
  }

  function shouldDiscard(relic, rules, placed) {
    if (relic.uniqueId) {
      const type = legendaryRuleKey(relic.uniqueId, relic.name);
      return rules.uniques.has(type) && !rules.use.has(type);
    }
    if (!rules.regular || ruleWarning(rules)) return false;
    const groups = rules.groups.filter(group => group.effects.size);
    if (groups.length) {
      if (!Array.isArray(relic.affixes)) return false;
      const keys = new Set(relic.affixes.map(effectKey));
      const shape = relicShape(relic);
      if (keys.has('') || (!shape && groups.some(group => group.shapes.size))) return false;
      const matches = group => matchesGroup(group, keys, shape);
      if (rules.requireBoth ? groups.every(matches) : groups.some(matches)) return false;
    }
    return !upgradesAltarRelic(relic, placed);
  }

  function cleanupEnabled() {
    return discardRules.regular || discardRules.uniques.size > 0;
  }

  function settlementKey(data) {
    const summary = data?.lastRunSummary;
    const number = data?.stats?.runsStarted;
    return data && !data.activeRun && summary?.outcome && summary.finishedAt && Number.isSafeInteger(number)
      ? JSON.stringify([number, summary.finishedAt]) : null;
  }

  async function cleanSettlement(job, settled, data) {
    assertRunning(job);
    const settlement = settlementKey(settled);
    lockerStatus.textContent = '';
    if (!settlement || !cleanupEnabled()) return data;
    if (data.activeRun) {
      if (runCount(data) !== runCount(settled) + 1) throw new Error('圣所开场记录已变化，停止清理遗物');
    } else if (settlement !== settlementKey(data)) return data;
    const cleanupKey = `fpoe-sanctum:autoclean:${job.character}`;
    try {
      if (localStorage.getItem(cleanupKey) === settlement) return data;
      localStorage.setItem(cleanupKey, settlement);
    } catch {
      // The current page still processes each observed settlement once.
    }
    const matches = (relic, current) => shouldDiscard(relic, discardRules, current.altar.placed);
    // 只从结算时的遗物箱选候选。实际丢弃以开场及随后每次写入返回的最新状态为准。
    return discardLockerRelics(job, data, matchingLockerIds(settled, matches), matches, settlement);
  }

  function matchingLockerIds(data, matches) {
    return [...new Set(lockerRelics(data).filter(relic => matches(relic, data)).map(relic => relic.id))];
  }

  async function discardAllRegularRelics(job) {
    const initial = await read(job);
    const isRegular = relic => !relic.uniqueId;
    const candidates = matchingLockerIds(initial, isRegular);
    if (!candidates.length) return '';
    if (!window.confirm(`永久销毁遗物箱内的 ${candidates.length} 件常规遗物？\n本次包括筛选隐藏、命中保留词缀和能升级祭坛的常规遗物。传奇遗物和祭坛内遗物会保留。`)) return '';
    await discardLockerRelics(job, await read(job), candidates, isRegular);
    return '';
  }

  async function discardLockerRelics(job, data, candidates, matches, settlement = null) {
    const action = settlement ? '自动丢弃' : '批量丢弃';
    const activeNumber = settlement && data.activeRun ? runCount(data) : null;
    let discarded = 0;
    try {
      for (const relicId of candidates) {
        assertRunning(job);
        const relic = lockerRelics(data).find(relic => relic.id === relicId);
        if (!relic || !matches(relic, data)) continue;
        lockerStatus.textContent = `正在${action}遗物，已销毁 ${discarded}/${candidates.length} 件`;
        data = await write(job, '/relics/discard', { revision: data.revision, relicId });
        if (data.relicLocker.some(relic => relic.id === relicId)) throw new Error('服务端未确认销毁');
        discarded++;
        if (activeNumber !== null) {
          if (runCount(data) !== activeNumber) throw new Error('圣所开场记录已变化，停止清理遗物');
          if (!data.activeRun) break;
        } else if (settlement && settlement !== settlementKey(data)) throw new Error('圣所结算状态已变化');
        if (discarded < candidates.length) await delay(200, job.controller.signal);
      }
    } catch (error) {
      const message = `${action}已停止，已销毁 ${discarded}/${candidates.length} 件。${error.message}`;
      if (isCurrentCharacter(job.character)) lockerStatus.textContent = message;
      throw new Error(message);
    } finally {
      publish(job.character, ['sanctumChanged']);
    }
    if (isCurrentCharacter(job.character)) lockerStatus.textContent = '';
    return data;
  }

  function startPendingCleanup() {
    if (operation || !pendingCleanup || !isCurrentCharacter(id)) return;
    const settled = state;
    const settlement = pendingCleanup;
    pendingCleanup = null;
    if (settlementKey(settled) !== settlement) return;
    void start('cleanup', async job => {
      const latest = await read(job);
      if (settlementKey(latest) === settlement) await cleanSettlement(job, settled, latest);
      return '';
    });
  }

  function start(kind, action) {
    return packTasks.run('sanctum', {
      title: kind === 'run' ? '禁忌圣所' : '圣所遗物处理',
      route: onSanctum() ? location.pathname + location.search + location.hash : '/sanctum',
      nodes: kind === 'run' ? [status, lockerStatus] : [lockerStatus],
      anchor: kind === 'run' ? panel : null,
      cancel: () => { if (kind === 'run') stop.click(); else if (operation) stopJob(operation); }
    }, () => startSanctum(kind, action));
  }

  async function startSanctum(kind, action) {
    if (operation || !isCurrentCharacter(id) || (kind !== 'cleanup' && !onSanctum())) return;
    const job = { kind, character: id, controller: new AbortController() };
    const output = kind === 'run' ? status : lockerStatus;
    operation = job;
    cancelRefresh();
    output.textContent = '正在读取圣所…';
    render();
    try {
      const work = async lock => {
        if (!lock) throw new Error('另一标签页正在操作圣所');
        return action(job);
      };
      const message = await (navigator.locks
        ? navigator.locks.request(`fpoe-sanctum:${job.character}`, { ifAvailable: true }, work)
        : work(true));
      if (isCurrentCharacter(job.character)) output.textContent = message;
    } catch (error) {
      if (isCurrentCharacter(job.character)) {
        output.textContent = job.kind === 'run' && job.stop
          ? '已停止续跑。当前场按游戏策略继续' : error.message;
      }
    } finally {
      operation = null;
      render();
      void refresh(id);
    }
  }

  function button(label, modifier = '') {
    const element = document.createElement('button');
    element.type = 'button';
    element.className = `ant-btn ant-btn-sm ${modifier || 'ant-btn-default'}`;
    element.textContent = label;
    return element;
  }

  const panel = document.createElement('section');
  panel.className = 'league-panel fpoe-sanctum-assistant';
  panel.setAttribute('aria-label', '自动跑圣所');
  const controls = document.createElement('div');
  controls.style.cssText = 'display:flex;align-items:center;flex-wrap:wrap;gap:8px';
  const levelSelect = document.createElement('select');
  levelSelect.className = 'ant-input ant-input-sm';
  levelSelect.style.width = 'auto';
  levelSelect.setAttribute('aria-label', '续跑典籍等级');
  levelSelect.title = '下次开场使用所选等级，直到该等级典籍用完。';
  const startButton = button('自动跑圣所', 'ant-btn-primary');
  startButton.title = '按选定典籍等级循环续跑，直到手动停止、典籍用完或游戏状态中断。';
  const stop = button('停止续跑');
  stop.title = '停止自动开启下一场。需中断当前场时，请使用游戏的「暂离圣所」。';
  const status = document.createElement('output');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-label', '自动跑圣所进度');
  status.className = 'league-muted';
  const lockerStatus = document.createElement('output');
  lockerStatus.setAttribute('role', 'status');
  lockerStatus.setAttribute('aria-label', '遗物丢弃进度');
  lockerStatus.className = 'league-muted';
  const discardRegular = button('丢弃全部常规遗物', 'ant-btn-default ant-btn-dangerous');
  discardRegular.style.flexShrink = '0';
  const discardSettings = document.createElement('details');
  const settingsTitle = document.createElement('summary');
  settingsTitle.textContent = '遗物自动处理设置';
  const ruleControls = document.createElement('fieldset');
  ruleControls.style.cssText = 'display:grid;gap:8px;padding:8px 0;margin:0;border:0';
  const regularLabel = document.createElement('label');
  const regularCheck = document.createElement('input');
  regularCheck.type = 'checkbox';
  regularLabel.append(regularCheck, ' 结算后自动丢弃未命中保留规则的常规遗物');
  const combineRules = document.createElement('select');
  combineRules.className = 'ant-input ant-input-sm';
  combineRules.style.width = 'auto';
  combineRules.setAttribute('aria-label', '两组保留条件');
  combineRules.append(new Option('满足任一组', 'any'), new Option('必须同时命中两组', 'both'));
  const ruleHeader = document.createElement('div');
  ruleHeader.style.cssText = 'display:flex;align-items:center;gap:6px 12px;flex-wrap:wrap';
  ruleHeader.append(regularLabel, combineRules);
  const ruleHint = document.createElement('p');
  ruleHint.setAttribute('role', 'status');
  const groupRow = document.createElement('div');
  groupRow.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,340px),1fr));gap:8px';

  function ruleBox() {
    const box = document.createElement('fieldset');
    box.style.cssText = 'min-width:0;margin:0;padding:4px 8px 8px;border:1px var(--fp-stroke,solid) var(--fp-line,var(--border-color,#555))';
    const legend = document.createElement('legend');
    legend.style.cssText = 'width:auto;margin:0;font-size:inherit;color:inherit';
    box.append(legend);
    return { box, legend };
  }

  const groupViews = ['命中一条', '命中两条'].map((title, index) => {
    const { box, legend } = ruleBox();
    const shapes = document.createElement('div');
    shapes.style.cssText = 'display:flex;flex-wrap:wrap;gap:2px 8px;align-items:center;margin-bottom:6px';
    const search = document.createElement('input');
    search.type = 'search';
    search.className = 'ant-input ant-input-sm';
    search.style.cssText = 'width:100%;box-sizing:border-box;margin-bottom:6px';
    search.placeholder = '搜索词缀效果';
    search.setAttribute('aria-label', title + ' · 搜索词缀');
    search.addEventListener('input', () => renderGroup(index));
    const list = document.createElement('div');
    list.style.cssText = 'display:grid;gap:4px;max-height:15em;overflow:auto';
    box.append(shapes, search, list);
    groupRow.append(box);
    return { title, legend, shapes, search, list };
  });
  const { box: uniqueBox, legend: uniqueLegend } = ruleBox();
  const uniqueList = document.createElement('div');
  uniqueList.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:4px 12px';
  uniqueBox.append(uniqueList);
  ruleControls.append(ruleHeader, ruleHint, groupRow, uniqueBox);
  const rulesSummary = document.createElement('p');
  rulesSummary.className = 'league-muted';
  rulesSummary.textContent = '连续跑时先开下一场，再清理上一场的遗物。能严格升级祭坛同尺寸遗物的常规遗物会保留。每次开场前，若传奇槽为空，按遗物箱从上到下使用第一件设为「自动使用」且符合典籍等级的遗物。';
  ruleControls.append(rulesSummary);
  discardSettings.append(settingsTitle, ruleControls);
  const statistics = document.createElement('details');
  statistics.style.marginTop = '8px';
  const statisticsTitle = document.createElement('summary');
  const statisticsOverview = document.createElement('p');
  const rewardTable = document.createElement('div');
  rewardTable.style.cssText = 'max-height:16em;overflow:auto';
  const runSelect = document.createElement('select');
  runSelect.className = 'ant-input ant-input-sm';
  runSelect.style.cssText = 'width:auto;max-width:100%;margin:6px 0';
  runSelect.setAttribute('aria-label', '查看圣所场次');
  const statisticsRun = document.createElement('div');
  const statisticsAltar = document.createElement('p');
  statistics.append(statisticsTitle, statisticsOverview, rewardTable, runSelect, statisticsRun, statisticsAltar);
  const guideToggle = document.createElement('details');
  guideToggle.style.cssText = 'margin-inline-start:auto;flex:none';
  const guideTitle = document.createElement('summary');
  guideTitle.textContent = '圣所属性说明';
  guideToggle.append(guideTitle);
  const guide = document.createElement('dl');
  guide.id = 'fpoe-sanctum-resource-guide';
  guide.hidden = true;
  guide.style.marginTop = '8px';
  guideTitle.setAttribute('aria-controls', guide.id);
  guideToggle.addEventListener('toggle', () => {
    guide.hidden = !guideToggle.open;
  });
  for (const [name, description] of Object.entries(resourceHelp)) {
    const term = document.createElement('dt');
    term.textContent = name;
    const definition = document.createElement('dd');
    definition.textContent = description;
    guide.append(term, definition);
  }
  controls.append(levelSelect, startButton, stop, status, guideToggle);
  packPanel(panel, '圣所助手', stop);
  discardSettings.classList.add('fp-settings');
  discardRegular.classList.add('fp-danger');
  lockerStatus.classList.add('fp-notice');
  panel.append(controls, guide, statistics);

  const numberFormat = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 });
  const rewardQuantityFormat = new Intl.NumberFormat('en-US', {
    notation: 'compact', maximumSignificantDigits: 3, useGrouping: false
  });
  const runDateFormat = new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false
  });

  function formatDuration(milliseconds) {
    const seconds = Math.round(milliseconds / 1000);
    const minutes = Math.floor(seconds / 60);
    return minutes > 0 ? `${minutes}分${seconds % 60}秒` : `${seconds}秒`;
  }

  function formatRewardQuantity(amount) {
    return rewardQuantityFormat.format(amount).replace(/K$/, 'k');
  }

  function renderRewardTable(rewardStats) {
    const totals = Object.entries(rewardStats.totals).map(([key, amount]) => ({ key, name: JSON.parse(key)[1], amount }));
    if (!totals.length) {
      rewardTable.textContent = '暂无结算奖励';
      return;
    }
    const table = document.createElement('table');
    table.style.cssText = 'width:100%;text-align:left';
    const head = table.createTHead().insertRow();
    for (const title of ['结算奖励', '总数量', '场均数量']) {
      const cell = document.createElement('th');
      cell.scope = 'col';
      cell.textContent = title;
      head.append(cell);
    }
    const body = table.createTBody();
    for (const total of sortSettlementRewards(totals)) {
      const row = body.insertRow();
      const name = starredRewards.has(total.name) ? `★★ ${total.name} ★★` : total.name;
      for (const value of [name, formatRewardQuantity(total.amount), formatRewardQuantity(total.amount / rewardStats.runs)]) {
        row.insertCell().textContent = value;
      }
    }
    rewardTable.replaceChildren(table);
  }

  function renderSelectedRun() {
    statisticsRun.replaceChildren();
    const live = runSelect.value === 'active';
    const selected = live ? runHistory.pending : runHistory.runs.find(run => String(run.number) === runSelect.value);
    if (!selected) return;
    const { initial, last, duration } = selected;
    if (!live && Number.isFinite(duration)) {
      const elapsed = document.createElement('p');
      elapsed.textContent = `本场用时 ${formatDuration(duration)}`;
      statisticsRun.append(elapsed);
    }
    if (last) {
      const names = [['坚毅', 'resolve', 'maxResolve'], ['启迪', 'inspiration', 'maxInspiration'], ['耀金币', 'aureus']];
      const display = names.filter(([, key]) => Number.isFinite(last[key])).map(([label, key, maximum]) => {
        const value = snapshot => `${numberFormat.format(snapshot[key])}${maximum && snapshot[maximum] > 0 ? `/${snapshot[maximum]}` : ''}`;
        const current = value(last);
        const starting = Number.isFinite(initial?.[key]) ? value(initial) : current;
        return `${label} ${starting === current ? current : `${starting} → ${current}`}`;
      });
      display.push(...['苦痛', '恩赐', '契约'].map(type => `${type} ${last.effects.filter(effect => effect.type.endsWith(type)).length}`));
      if (Number.isFinite(last.immediateRewardsCount)) display.push(`即时贡品 ${last.immediateRewardsCount} 项`);
      const resources = document.createElement('p');
      resources.textContent = `${live ? '当前' : '结算前最后记录'}${last.floor ? ` · 第 ${last.floor} 层` : ''} · ${display.join(' · ')}`;
      statisticsRun.append(resources);
      if (last.effects.length) {
        const list = document.createElement('ul');
        for (const effect of last.effects) {
          const item = document.createElement('li');
          item.textContent = `${effect.type} · ${effect.name}${effect.description ? ` · ${effect.description}` : ''}`;
          list.append(item);
        }
        statisticsRun.append(list);
      }
    } else if (!live) {
      const unavailable = document.createElement('p');
      unavailable.textContent = '本场只有游戏结算记录';
      statisticsRun.append(unavailable);
    }
  }

  function renderStatistics() {
    const { runs: records, rewardStats } = runHistory;
    const completed = records.filter(run => successfulOutcomes.has(run.outcome));
    const timed = completed.filter(run => Number.isFinite(run.duration));
    const average = timed.length ? timed.reduce((total, run) => total + run.duration, 0) / timed.length : null;
    statisticsTitle.textContent = `圣所收益统计${average === null ? '' : ` · 平均通关用时 ${formatDuration(average)}`}`;
    if (!statistics.open) return;
    statisticsOverview.textContent = `近 ${records.length} 场记录 · 通关 ${completed.length} 场 · 奖励累计 ${rewardStats.runs} 场 · ${average === null ? '暂无可计时的通关记录' : `平均通关用时 ${formatDuration(average)}（${timed.length} 场）`}${statsSaveFailed ? ' · 浏览器未能保存统计' : ''}`;
    renderRewardTable(rewardStats);
    const options = records.map(run => {
      const outcome = successfulOutcomes.has(run.outcome) ? '通关' : outcomes[run.outcome] || '已结束';
      const time = Number.isFinite(run.finishedAt) ? ` · ${runDateFormat.format(run.finishedAt)}` : '';
      return new Option(`第 ${run.number} 场 · ${outcome}${run.level ? ` · Lv.${run.level}` : ''}${time}`, run.number);
    });
    if (state?.activeRun && runHistory.pending) options.unshift(new Option('当前场次', 'active'));
    runSelect.replaceChildren(...options);
    if (options.some(option => option.value === selectedRun)) runSelect.value = selectedRun;
    runSelect.hidden = !options.length;
    renderSelectedRun();
    const altarStats = state?.altar?.totalStats ?? [];
    statisticsAltar.textContent = altarStats.length
      ? `当前祭坛效果 · ${altarStats.map(effect => `${effect.label} ${effect.value}`).join(' · ')}` : '';
  }

  statistics.addEventListener('toggle', renderStatistics);
  runSelect.addEventListener('change', () => {
    selectedRun = runSelect.value;
    renderSelectedRun();
  });

  function updateRuleHint() {
    const warning = ruleWarning(discardRules);
    ruleHint.className = warning ? '' : 'league-muted';
    if (warning) {
      ruleHint.textContent = warning + ' 已暂停自动丢弃常规遗物。';
    } else if (!discardRules.groups.some(group => group.effects.size)) {
      ruleHint.textContent = '尚未选择词缀。开启后仅保留能严格升级祭坛的常规遗物。';
    } else {
      ruleHint.textContent = discardRules.requireBoth
        ? '同一件遗物须满足两组的形状和词缀要求。两组可共用同一条词缀。'
        : '满足任意一组即可保留。未选词缀的组不生效，命中两条须为不同词缀。';
    }
    groupViews.forEach(({ legend, title }, index) => {
      const count = discardRules.groups[index].effects.size;
      legend.textContent = title + (count ? ` · 已选 ${count} 种词缀` : ' · 未设置');
    });
  }

  function ruleCheckbox(name, checked, change) {
    const label = document.createElement('label');
    const check = document.createElement('input');
    check.type = 'checkbox';
    check.checked = checked;
    check.addEventListener('change', () => {
      change(check.checked);
      saveDiscardRules();
      updateRuleHint();
    });
    label.append(check, ' ' + name);
    return label;
  }

  function renderShapes(index, options) {
    const { shapes } = groupViews[index];
    const selected = discardRules.groups[index].shapes;
    const reset = button('不限');
    reset.disabled = !selected.size;
    reset.addEventListener('click', () => {
      selected.clear();
      saveDiscardRules();
      updateRuleHint();
      renderShapes(index, options);
    });
    shapes.replaceChildren('形状（宽×高）', reset, ...[...options].map(shape =>
      ruleCheckbox(shape, selected.has(shape), checked => {
        if (checked) selected.add(shape);
        else selected.delete(shape);
        reset.disabled = !selected.size;
      })));
  }

  let effectChoices = [];
  function renderGroup(index) {
    const { list, search } = groupViews[index];
    const selected = discardRules.groups[index].effects;
    const query = search.value.replace(/\s/g, '').toLowerCase();
    const matches = effectChoices.filter(([key, name]) => !query || name.replace(/\s/g, '').toLowerCase().includes(query)
      || key.toLowerCase().includes(query));
    list.replaceChildren(...matches.map(([key, name]) => ruleCheckbox(name, selected.has(key), checked => {
      if (checked) selected.set(key, name);
      else selected.delete(key);
    })));
    if (!matches.length) list.textContent = '没有符合搜索的词缀效果';
  }

  function showUniqueRules(uniques) {
    const ordered = Array.from(uniques, ([key, name]) => {
      const catalogEntry = legendaryRelics.get(key);
      const info = seenRelicEffects.get(key) ?? catalogEntry;
      return { key, name, catalogEntry, info, level: Number(info?.minTomeLevel) || 0 };
    });
    ordered.sort((first, second) => second.level - first.level || first.name.localeCompare(second.name, 'zh-CN'));
    uniqueList.replaceChildren(...ordered.map(({ key, name, catalogEntry, info }) => {
      const card = document.createElement('div');
      const label = document.createElement('label');
      label.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px';
      const select = document.createElement('select');
      select.className = 'ant-input ant-input-sm';
      select.style.width = 'auto';
      select.setAttribute('aria-label', name);
      select.append(new Option('保留', 'keep'), new Option('自动使用', 'use'), new Option('自动丢弃', 'discard'));
      select.value = discardRules.use.has(key) ? 'use' : discardRules.uniques.has(key) ? 'discard' : 'keep';
      select.addEventListener('change', () => {
        discardRules.use.delete(key);
        discardRules.uniques.delete(key);
        if (select.value === 'use') discardRules.use.set(key, name);
        if (select.value === 'discard') discardRules.uniques.set(key, name);
        saveDiscardRules();
      });
      label.append(name, select);
      card.append(label);
      if (info) {
        const description = document.createElement('div');
        description.className = 'league-muted';
        const rewardText = catalogEntry?.guaranteedDrop
          ? `击败天灾先驱利西亚后必掉传奇${catalogEntry.guaranteedDrop}` : info.rewardText;
        const lines = [
          info.minTomeLevel && `典籍 Lv.${info.minTomeLevel}+`,
          info.challengeText && `挑战 · ${info.challengeText}`,
          rewardText && `奖励 · ${rewardText}`
        ];
        for (const line of lines.filter(Boolean)) {
          const row = document.createElement('div');
          row.textContent = line;
          description.append(row);
        }
        card.append(description);
      }
      return card;
    }));
    if (!ordered.length) uniqueList.textContent = '暂无可选传奇遗物';
  }

  function renderDiscardRules() {
    const effects = new Map(regularRelicEffects);
    const shapes = new Set(['1×2', '2×1', '1×3', '3×1', '1×4', '4×1', '2×2']);
    for (const group of discardRules.groups) {
      for (const [key, name] of group.effects) effects.set(key, name);
      for (const shape of group.shapes) shapes.add(shape);
    }
    const uniques = new Map([...legendaryRelics].map(([key, relic]) => [key, relic.name]));
    for (const [key, name] of [...discardRules.uniques, ...discardRules.use]) uniques.set(key, name);
    const relics = state ? [
      ...state.relicLocker, ...state.altar.placed.map(entry => entry.relic), state.altar.uniqueRelic, state.activeRun?.uniqueRelic
    ] : [];
    for (const relic of relics) {
      const shape = relic && !relic.uniqueId && relicShape(relic);
      if (shape) shapes.add(shape);
      if (relic?.uniqueId && relic.name) {
        const key = legendaryRuleKey(relic.uniqueId, relic.name);
        uniques.set(key, relic.name);
        const old = seenRelicEffects.get(key) ?? legendaryRelics.get(key);
        seenRelicEffects.set(key, {
          minTomeLevel: relic.minTomeLevel ?? old?.minTomeLevel,
          challengeText: relic.challengeText || old?.challengeText,
          rewardText: relic.rewardText || old?.rewardText
        });
      } else if (Array.isArray(relic?.affixes)) {
        for (const affix of relic.affixes) {
          const key = effectKey(affix);
          if (key && typeof affix.text === 'string') effects.set(key, affix.text.replace(/[+−-]?\d+(?:\.\d+)?/g, '#'));
        }
      }
    }
    regularCheck.checked = discardRules.regular;
    combineRules.value = discardRules.requireBoth ? 'both' : 'any';
    ruleControls.disabled = Boolean(operation || !id);
    effectChoices = [...effects].sort((a, b) => a[1].localeCompare(b[1], 'zh-CN'));
    groupViews.forEach((_, index) => {
      renderShapes(index, shapes);
      renderGroup(index);
    });
    updateRuleHint();
    uniqueLegend.textContent = `传奇遗物处理方式（${uniques.size} 种）`;
    showUniqueRules(uniques);
  }

  function renderTomeOptions() {
    const available = tomes();
    selectedTomeLevel ??= state?.activeRun?.areaLevel ?? available[0]?.areaLevel ?? null;
    const hasSelected = available.some(tome => tome.areaLevel === selectedTomeLevel);
    const choices = available.map(tome => [tome.areaLevel, `Lv.${tome.areaLevel} 典籍 ×${tome.count}`, false]);
    if (selectedTomeLevel !== null && !hasSelected) {
      choices.unshift([selectedTomeLevel, `Lv.${selectedTomeLevel} 典籍已用完`, true]);
    }
    if (!choices.length) choices.push(['', '无可用典籍', true]);

    const signature = JSON.stringify(choices);
    if (signature !== renderedTomeOptions) {
      renderedTomeOptions = signature;
      levelSelect.replaceChildren(...choices.map(([value, label, disabled]) => {
        const option = new Option(label, value);
        option.disabled = disabled;
        return option;
      }));
    }
    const value = String(selectedTomeLevel ?? '');
    if (levelSelect.value !== value) levelSelect.value = value;
    levelSelect.disabled = !available.length;
    startButton.disabled = Boolean(operation || !id || (!hasSelected && !state?.activeRun));
  }

  function render() {
    renderTomeOptions();
    stop.style.display = operation?.kind === 'run' ? '' : 'none';
    stop.disabled = Boolean(operation?.stop);
    discardRegular.disabled = Boolean(operation || !id);
    renderDiscardRules();
    renderStatistics();
  }

  levelSelect.addEventListener('change', () => {
    selectedTomeLevel = Number(levelSelect.value);
    renderTomeOptions();
  });
  startButton.addEventListener('click', () => void start('run', runSanctum));
  stop.addEventListener('click', () => {
    if (operation?.kind !== 'run') return;
    stopJob(operation);
    status.textContent = '正在停止续跑，当前场按游戏策略继续';
    render();
  });
  regularCheck.addEventListener('change', () => {
    discardRules.regular = regularCheck.checked;
    saveDiscardRules();
  });
  combineRules.addEventListener('change', () => {
    discardRules.requireBoth = combineRules.value === 'both';
    saveDiscardRules();
    updateRuleHint();
  });
  discardRegular.addEventListener('click', () => void start('discard', discardAllRegularRelics));
  function scan() {
    scanQueued = false;
    const nextPage = onSanctum() ? document.querySelector('.sanctum-page') : null;
    const enteringPage = nextPage && nextPage !== page;
    page = nextPage;
    const nextId = page || id || operation ? characterId() : null;
    const switchedCharacter = nextId !== id;
    if (switchedCharacter) {
      if (operation) stopJob(operation);
      cancelRefresh();
      id = nextId;
      state = null;
      selectedTomeLevel = null;
      pendingCleanup = null;
      discardRules = loadDiscardRules(id);
      seenRelicEffects.clear();
      for (const view of groupViews) view.search.value = '';
      discardSettings.open = false;
      statsSaveFailed = false;
      runHistory = loadRunHistory(id);
      selectedRun = null;
      status.textContent = '';
      lockerStatus.textContent = '';
      render();
    }
    if (!canRefresh(id)) cancelRefresh();
    if (page && (enteringPage || switchedCharacter)) void refresh(id);
    if (!page) return;
    if (panel.parentElement !== page) page.querySelector('header')?.after(panel);
    for (const label of page.querySelectorAll('.sanctum-stat-strip .league-stat-label')) {
      const description = resourceHelp[label.textContent.trim()];
      if (typeof description === 'string') label.parentElement.title = description;
    }
    const lockerHeader = page.querySelector('.sanctum-locker-head');
    const lockerFilters = lockerHeader?.querySelector('.sanctum-locker-filters') ?? lockerHeader;
    if (lockerFilters && discardRegular.parentElement !== lockerFilters) lockerFilters.prepend(discardRegular);
    if (lockerHeader && lockerHeader.nextElementSibling !== discardSettings) {
      lockerHeader.after(discardSettings, lockerStatus);
    }
  }

  function queueScan() {
    if (scanQueued) return;
    scanQueued = true;
    requestAnimationFrame(scan);
  }

  new MutationObserver(queueScan).observe(document.body, { childList: true, subtree: true });
  window.addEventListener('popstate', queueScan);
  window.addEventListener('storage', event => {
    if (id && event.key === discardRulesKey(id)) {
      discardRules = loadDiscardRules(id);
      render();
    }
    queueScan();
  });
  window.PubSub?.subscribe?.('characterChanged', queueScan);
  function onGameChange() {
    if (operation?.kind === 'run') operation.wake?.();
    else void refresh(id);
  }
  window.PubSub?.subscribe?.('sanctumChanged', onGameChange);
  window.PubSub?.subscribe?.('atlasMapChanged', onGameChange);
  window.setInterval(() => {
    if (state?.activeRun) void refresh(id);
  }, pollMs);
  scan();
})();
} catch (error) {
  console.error('[玩法整合包] FPOE 圣所助手 初始化失败', error);
}

// FPOE驱灵仪式助手.user.js · 1.0.0
try {
(() => {
  'use strict';

  // 1.0.0：按原版通货子类聚合恩典，以圣所优先级排序并逐笔领取，暗金按实际装备的图鉴 T 级排序，显示灵柩三档技能、命运卡奖励和预兆效果，仅重置已完成地图。
  const rootClass = 'fpoe-ritual-assistant';
  const tiers = ['T0', 'T1', 'T2', 'T3', 'T4', 'T5'];
  const categories = [
    ['omen', '预兆'], ['vessel', '驱灵法器'], ['corpse', '灵柩'], ['unique', '暗金'],
    ['divination', '命运卡'], ['currency', '通货'], ['gem', '技能石'], ['map', '地图'],
    ['rare', '稀有物品'], ['other', '其他']
  ];
  const categoryRank = new Map(categories.map(([key], index) => [key, index]));
  // 原版通货页的分组顺序和物品 ID。预兆仍使用恩典列表的独立分类。
  const currencySections = [
    ['heist', '夺宝奇兵', [507]],
    ['normal', '普通通货', []],
    ['catalyst', '催化剂', [[24, 33], [41, 43]]],
    ['oil', '菌潮圣油', [[45, 60], 634]],
    ['influence', '势力通货', [[79, 86]]],
    ['eldritch', '古灵通货', [[67, 78]]],
    ['thread', '丝线', [250, [252, 261]]],
    ['astrolabe', '星盘', [[480, 489]]],
    ['ember', '不灭余烬', [[550, 560]]],
    ['chisel', '贤主钉', [[470, 474]]],
    ['beyond', '超越通货', [[400, 408]]],
    ['offering', '升华试炼', [[445, 448]]],
    ['delirium', '惊悸迷雾', [410, 411]],
    ['memory', '回忆', [[420, 428]]],
    ['legion', '军团', [[275, 284]]],
    ['expedition', '先祖秘藏', [[322, 329]]],
    ['veiled', '加密通货', [87, 88]],
    ['lifeforce', '命能', [[20, 23], 64]],
    ['tattoo', '文身', [[197, 249]]],
    ['runegraft', '符文嵌板', [[600, 631]]],
    ['essence', '精华通货', [[89, 193], 370]]
  ];
  const currencyRank = new Map(currencySections.map(([key], index) => [key, index]));
  // 沿用圣所助手 rewardRanks 中的通货顺序，按正式服 ID 匹配改名物品。
  const currencyPriority = new Map([
    15, 39, 19, 262, 13, 9, 61, 449, 18, 87, // 魔镜至加密崇高石
    10, 8, 40, 34, 38, 12, 14, 450, 11, 3, 6, // 混沌石至点金石
    1, 2, 7, 5, 4, 17, 16, 490, 44 // 工匠石至智慧卷轴
  ].map((id, index) => [id, index]));
  const namedCurrencySections = [
    ['essence', /精华(?:\s*[（(]T\d+[）)])?$/], ['oil', /圣油$/],
    ['tattoo', /文身$/], ['runegraft', /符文嵌板$/], ['delirium', /迷雾宝珠$/]
  ];
  // 通货 ID 和效果来自正式服通货目录。
  const omenEffects = new Map([
    [287, '与链接石一起使用，必定获得最多的连接。'],
    [288, '与工匠石一起使用，必定获得最多的插槽。'],
    [289, '与幻色石一起使用，至少获得红、绿、蓝插槽各 1 个。'],
    [290, '与机会石一起使用，可变成传奇的底材必定变成传奇。']
  ]);
  // 流亡编年史灵柩图鉴，按物品或怪物的 Metadata ID 末段区分变体。
  const corpseSkills = new Map([
    ["AdmiralHigh", ["Perfect_Naval_Officer", "施放火炮弹幕 · 施放潮汐波 · 召唤喷泉 · 精准 · 周围友军受到的冰霜伤害降低"]],
    ["AdmiralLow", ["Imperfect_Naval_Officer", "施放火炮弹幕 · 施放潮汐波 · 召唤喷泉"]],
    ["AdmiralMid", ["Naval_Officer", "施放火炮弹幕 · 施放潮汐波 · 召唤喷泉 · 精准"]],
    ["AnimatedSwordHigh", ["Perfect_Dancing_Sword", "旋风斩 · 破空斩 · 剑如雨下 · 周围友军的攻击有 20% 的几率穿刺 · 周围友军的穿刺效果提高 30%"]],
    ["AnimatedSwordLow", ["Imperfect_Dancing_Sword", "旋风斩 · 破空斩 · 剑如雨下"]],
    ["AnimatedSwordMid", ["Dancing_Sword", "旋风斩 · 破空斩 · 剑如雨下 · 周围友军的攻击有 20% 的几率穿刺"]],
    ["BarrageDemonHigh", ["Perfect_Needle_Horror", "投掷物理投射物 · 穿刺效果提高 100% · 主人的穿刺效果提高 10%"]],
    ["BarrageDemonLow", ["Imperfect_Needle_Horror", "投掷物理投射物"]],
    ["BarrageDemonMid", ["Needle_Horror", "投掷物理投射物 · 穿刺效果提高 100%"]],
    ["BasaliskHigh", ["Perfect_Serpent_Warrior", "非防御时挥剑攻击 · 防御时发射炮击 · 击中时施加 2 秒的死亡凋零 · 击中中毒的敌人时产生混沌光环"]],
    ["BasaliskLow", ["Imperfect_Serpent_Warrior", "非防御时挥剑攻击 · 防御时发射炮击"]],
    ["BasaliskMid", ["Serpent_Warrior", "非防御时挥剑攻击 · 防御时发射炮击 · 击中时施加 2 秒的死亡凋零"]],
    ["CasterDemonHigh", ["Perfect_Pain_Artist", "法术的基础暴击几率为 1% · 基础暴击伤害为 400% · 周围友军的爆击伤害加成 +30% · 施放奋锐光环"]],
    ["CasterDemonLow", ["Imperfect_Pain_Artist", "法术的基础暴击几率为 1% · 基础暴击伤害为 400%"]],
    ["CasterDemonMid", ["Pain_Artist", "法术的基础暴击几率为 1% · 基础暴击伤害为 400% · 周围友军的爆击伤害加成 +30%"]],
    ["CycloneDemonHigh", ["Perfect_Sawblade_Horror", "旋风斩 · 劈砍 · 击中造成瘫痪 · 主人的瘫痪效果提高 10%"]],
    ["CycloneDemonLow", ["Imperfect_Sawblade_Horror", "旋风斩 · 劈砍"]],
    ["CycloneDemonMid", ["Sawblade_Horror", "旋风斩 · 劈砍 · 击中造成瘫痪"]],
    ["DeathKnightHigh", ["Perfect_Restless_Knight", "重击 · 新星"]],
    ["DeathKnightLow", ["Imperfect_Restless_Knight", "重击 · 新星"]],
    ["DeathKnightMid", ["Restless_Knight", "重击 · 新星"]],
    ["DemonBossHigh", ["Perfect_Blood_Demon", "喷吐鲜血 · 施加腐化之血 · 吸收腐化之血并将其引爆，根据腐化之血的伤害造成物理伤害 · 施放尊严"]],
    ["DemonBossLow", ["Imperfect_Blood_Demon", "喷吐鲜血 · 施加腐化之血"]],
    ["DemonBossMid", ["Blood_Demon", "喷吐鲜血 · 施加腐化之血 · 吸收腐化之血并将其引爆，根据腐化之血的伤害造成物理伤害"]],
    ["DualstrikeDemonHigh", ["Perfect_Slashing_Horror", "使用双持打击 · 周期性激怒 · 受到主人的怒火影响 · 主人获得等同于 5% 物理伤害的额外火焰伤害"]],
    ["DualstrikeDemonLow", ["Imperfect_Slashing_Horror", "使用双持打击 · 周期性激怒"]],
    ["DualstrikeDemonMid", ["Slashing_Horror", "使用双持打击 · 周期性激怒 · 受到主人的怒火影响"]],
    ["FaridunAstralAcolyteHigh", ["Perfect_Adherent_of_Zarokh", "裂地之击 · 使用裂地之击新星 · 施放愤怒"]],
    ["FaridunAstralAcolyteLow", ["Imperfect_Adherent_of_Zarokh", "裂地之击"]],
    ["FaridunAstralAcolyteMid", ["Adherent_of_Zarokh", "裂地之击 · 使用裂地之击新星"]],
    ["FaridunGolemancerHigh", ["Perfect_Astral_Lich", "射出星界投射物 · 产生星辰锁链地雷 · 击中时对敌人施加时空锁链诅咒"]],
    ["FaridunGolemancerLow", ["Imperfect_Astral_Lich", "射出星界投射物"]],
    ["FaridunGolemancerMid", ["Astral_Lich", "射出星界投射物 · 产生星辰锁链地雷"]],
    ["FaridunWarlockHigh", ["Perfect_Conjuror_of_Rot", "产生鲜血脓疱 · 召唤脓血害虫 · 产生腐蚀地面 · 施放怨毒光环"]],
    ["FaridunWarlockLow", ["Imperfect_Conjuror_of_Rot", "产生鲜血脓疱 · 召唤脓血害虫"]],
    ["FaridunWarlockMid", ["Conjuror_of_Rot", "产生鲜血脓疱 · 召唤脓血害虫 · 产生腐蚀地面"]],
    ["FirefuryHigh", ["Perfect_Fiery_Cannibal", "施放烈炎风暴 · 施放烈焰冲刺 · 若周围有冰封食人族友军，则获得强化 · 被强化时，施放火葬 · 被强化时，施放熔岩之击 · 施放火焰净化"]],
    ["FirefuryLow", ["Imperfect_Fiery_Cannibal", "施放烈炎风暴 · 施放烈焰冲刺 · 若周围有冰封食人族友军，则获得强化 · 被强化时，施放火葬"]],
    ["FirefuryMid", ["Fiery_Cannibal", "施放烈炎风暴 · 施放烈焰冲刺 · 若周围有冰封食人族友军，则获得强化 · 被强化时，施放火葬 · 被强化时，施放熔岩之击"]],
    ["FlameblasterHigh", ["Perfect_Riftcaster", "法杖投射物 · 传送 · 闪电箭 · 闪电爆炸物 · 闪电瀑布"]],
    ["FlameblasterLow", ["Imperfect_Riftcaster", "法杖投射物 · 传送 · 闪电箭 · 闪电爆炸物 · 闪电瀑布"]],
    ["FlameblasterMid", ["Riftcaster", "法杖投射物 · 传送 · 闪电箭 · 闪电爆炸物 · 闪电瀑布"]],
    ["FlaskloverHigh", ["Perfect_Druidic_Alchemist", "投掷毒爆灵药 · 药剂效果提高 200% · 主人每 3 秒获得 1层生命药剂充能"]],
    ["FlaskloverLow", ["Imperfect_Druidic_Alchemist", "投掷毒爆灵药"]],
    ["FlaskloverMid", ["Druidic_Alchemist", "投掷毒爆灵药 · 药剂效果提高 200%"]],
    ["ForgeHoundHigh", ["Perfect_Escaped_Prototype", "践踏 · 激光"]],
    ["ForgeHoundLow", ["Imperfect_Escaped_Prototype", "践踏 · 激光"]],
    ["ForgeHoundMid", ["Escaped_Prototype", "践踏 · 激光"]],
    ["GeofriHigh", ["Perfect_Blasphemer", "产生移动的诅咒之地 · 使用惩击 · 魔蛊可以影响无咒的敌人"]],
    ["GeofriLow", ["Imperfect_Blasphemer", "产生移动的诅咒之地"]],
    ["GeofriMid", ["Blasphemer", "产生移动的诅咒之地 · 使用惩击"]],
    ["GoddessHigh", ["Perfect_Judgemental_Spirit", "召唤魔侍 · 发射炮击 · 产生混沌奉献 · 产生火焰奉献 · 友军魔侍的攻击额外造成火焰和混沌伤害 · 施放纪律"]],
    ["GoddessLow", ["Imperfect_Judgemental_Spirit", "召唤魔侍 · 发射炮击 · 产生混沌奉献 · 产生火焰奉献"]],
    ["GoddessMid", ["Judgemental_Spirit", "召唤魔侍 · 发射炮击 · 产生混沌奉献 · 产生火焰奉献 · 友军魔侍的攻击额外造成火焰和混沌伤害"]],
    ["HailrakeHigh", ["Perfect_Frozen_Cannibal", "施放冰川之刺 · 施放极地装甲 · 使用冰霜之锤 · 若周围有炽焰食人族友军，则获得强化 · 被强化时，冰川之刺击中时触发冰霜新星 · 被强化时，冰霜之锤击中时触发寒冰冲击 · 施放冰霜净化"]],
    ["HailrakeLow", ["Imperfect_Frozen_Cannibal", "施放冰川之刺 · 施放极地装甲 · 使用冰霜之锤 · 若周围有炽焰食人族友军，则获得强化 · 被强化时，冰川之刺击中时触发冰霜新星"]],
    ["HailrakeMid", ["Frozen_Cannibal", "施放冰川之刺 · 施放极地装甲 · 使用冰霜之锤 · 若周围有炽焰食人族友军，则获得强化 · 被强化时，冰川之刺击中时触发冰霜新星 · 被强化时，冰霜之锤击中时触发寒冰冲击"]],
    ["HarvestBirdHigh", ["Perfect_Primal_Thunderbird", "施放破灭冲刺 · 施放雄姿尖鸣 · 雄姿尖鸣造成闪电曝露 · 施放优雅"]],
    ["HarvestBirdLow", ["Imperfect_Primal_Thunderbird", "施放破灭冲刺 · 施放雄姿尖鸣"]],
    ["HarvestBirdMid", ["Primal_Thunderbird", "施放破灭冲刺 · 施放雄姿尖鸣 · 雄姿尖鸣造成闪电曝露"]],
    ["HydraHigh", ["Perfect_Hydra", "射出弹幕箭矢 · 射出冰雹箭矢 · 射出分叉箭矢 · 施放憎恨"]],
    ["HydraLow", ["Imperfect_Hydra", "射出弹幕箭矢 · 射出冰雹箭矢"]],
    ["HydraMid", ["Hydra", "射出弹幕箭矢 · 射出冰雹箭矢 · 射出分叉箭矢"]],
    ["KudukuHigh", ["Perfect_Spirit_of_Fortune", "施放闪电新星 · 施放电球 · 施放闪电传送 · 施放雷霆 · 周围友军的闪电伤害特别幸运"]],
    ["KudukuLow", ["Imperfect_Spirit_of_Fortune", "施放闪电新星 · 施放电球 · 施放闪电传送"]],
    ["KudukuMid", ["Spirit_of_Fortune", "施放闪电新星 · 施放电球 · 施放闪电传送 · 施放雷霆"]],
    ["ManaPhantasmHigh", ["Perfect_Primal_Demiurge", "施放闪电爆发，击中施加力竭 · 施放清晰"]],
    ["ManaPhantasmLow", ["Imperfect_Primal_Demiurge", "施放闪电爆发"]],
    ["ManaPhantasmMid", ["Primal_Demiurge", "施放闪电爆发 · 施放清晰"]],
    ["MannequinHigh", ["Perfect_Dark_Marionette", "被击败后重塑 · 被击败时爆炸，造成相当于 5% 生命的物理、火焰和闪电伤害 · 爆炸造成烧灼"]],
    ["MannequinLow", ["Imperfect_Dark_Marionette", "被击败后重塑"]],
    ["MannequinMid", ["Dark_Marionette", "被击败后重塑 · 被击败时爆炸，造成相当于 5% 生命的物理、火焰和闪电伤害"]],
    ["MegaSkeletonHigh", ["Perfect_Runic_Skeleton", "每 10 点力量使武器物理伤害提高 20% · 击中时碾压 · 主人的物理攻击伤害总增 5%"]],
    ["MegaSkeletonLow", ["Imperfect_Runic_Skeleton", "每 10 点力量使武器物理伤害提高 20%"]],
    ["MegaSkeletonMid", ["Runic_Skeleton", "每 10 点力量使武器物理伤害提高 20% · 击中时碾压"]],
    ["OakHigh", ["Perfect_Warlord", "使用跃击 · 使用横扫 · 使用坚决战吼 · 使用不朽怒嚎 · 施放活力 · 与友军共享耐力球"]],
    ["OakLow", ["Imperfect_Warlord", "使用跃击 · 使用横扫 · 使用坚决战吼 · 使用不朽怒嚎"]],
    ["OakMid", ["Warlord", "使用跃击 · 使用横扫 · 使用坚决战吼 · 使用不朽怒嚎 · 施放活力"]],
    ["ReaperHigh", ["Perfect_Dark_Reaper", "造成流血 · 周围敌人的生命再生速度降低 50% · 可以对一个敌人造成最多 16 次流血 · 当敌人移动时，流血无法造成额外伤害"]],
    ["ReaperLow", ["Imperfect_Dark_Reaper", "造成流血"]],
    ["ReaperMid", ["Dark_Reaper", "造成流血 · 周围敌人的生命再生速度降低 50%"]],
    ["RobotArgusHigh", ["Perfect_Hulking_Miscreation", "召唤构造体 · 每 450 点护甲使攻击伤害提高 8% · 增强周围构造体，使其伤害提高 100%，攻击和施法速度加快 30%"]],
    ["RobotArgusLow", ["Imperfect_Hulking_Miscreation", "召唤构造体 · 每 450 点护甲使攻击伤害提高 5%"]],
    ["RobotArgusMid", ["Hulking_Miscreation", "召唤构造体 · 每 450 点护甲使攻击伤害提高 5% · 增强周围构造体，使其伤害提高 100%，攻击和施法速度加快 30%"]],
    ["ShepherdHigh", ["Perfect_Sanguimancer_Demon", "施放法术时损失一定比例的生命 · 生命降至 20% 时停止施法并回复至满血 · 消耗生命的 10% 会治疗周围友军 · 低血时使周围友军获得法术伤害"]],
    ["ShepherdLow", ["Imperfect_Sanguimancer_Demon", "施放法术时损失一定比例的生命 · 生命降至 20% 时停止施法并回复至满血"]],
    ["ShepherdMid", ["Sanguimancer_Demon", "施放法术时损失一定比例的生命 · 生命降至 20% 时停止施法并回复至满血 · 消耗生命的 10% 会治疗周围友军"]],
    ["SlammerDemonHigh", ["Perfect_Shadow_Berserker", "三连重击"]],
    ["SlammerDemonLow", ["Imperfect_Shadow_Berserker", "三连重击"]],
    ["SlammerDemonMid", ["Shadow_Berserker", "三连重击"]],
    ["SpiderLeaderHigh", ["Perfect_Spider_Matriarch", "召唤蜘蛛 · 友军蜘蛛的攻击造成额外的混沌伤害 · 主人的死亡凋零效果提高 10%"]],
    ["SpiderLeaderLow", ["Imperfect_Spider_Matriarch", "召唤蜘蛛"]],
    ["SpiderLeaderMid", ["Spider_Matriarch", "召唤蜘蛛 · 友军蜘蛛的攻击造成额外的混沌伤害"]],
    ["SynthesisGolemHigh", ["Perfect_Half-remembered_Goliath", "成为羁绊目标才能启动 · 受到的羁绊效果提高 100%"]],
    ["SynthesisGolemLow", ["Imperfect_Half-remembered_Goliath", "成为羁绊目标才能启动"]],
    ["SynthesisGolemMid", ["Half-remembered_Goliath", "成为羁绊目标才能启动 · 受到的羁绊效果提高 50%"]],
    ["TankyZombieHigh", ["Perfect_Meatsack", "极高额生命 · 被击中时释放腐蚀云雾 · 击中时嘲讽"]],
    ["TankyZombieLow", ["Imperfect_Meatsack", "高额生命"]],
    ["TankyZombieMid", ["Meatsack", "更高额生命 · 被击中时释放腐蚀云雾"]],
    ["TentacleMinionHigh", ["Perfect_Eldritch_Eye", "施放持续吟唱的闪电光线 · 无法施加感电 · 击中时移除感电并触发闪电爆炸 · 施放闪电净化"]],
    ["TentacleMinionLow", ["Imperfect_Eldritch_Eye", "施放持续吟唱的闪电光线 · 无法施加感电"]],
    ["TentacleMinionMid", ["Eldritch_Eye", "施放持续吟唱的闪电光线 · 无法施加感电 · 击中时移除感电并触发闪电爆炸"]],
    ["TigerHigh", ["Perfect_Forest_Tiger", "每 450 点闪避值使攻击伤害提高 5% · 击中时有 5% 的几率使周围友军获得一个狂怒球 · 施放迅捷"]],
    ["TigerLow", ["Imperfect_Forest_Tiger", "每 450 点闪避值使攻击伤害提高 5%"]],
    ["TigerMid", ["Forest_Tiger", "每 450 点闪避值使攻击伤害提高 5% · 击中时有 5% 的几率使周围友军获得一个狂怒球"]],
    ["TurtleHigh", ["Perfect_Guardian_Turtle", "为主人施加隆戈库莱的恩赐增益 · 主人获得 5% 物理伤害减免 · 施放坚定"]],
    ["TurtleLow", ["Imperfect_Guardian_Turtle", "为主人施加隆戈库莱的恩赐增益"]],
    ["TurtleMid", ["Guardian_Turtle", "为主人施加隆戈库莱的恩赐增益 · 主人获得 3% 物理伤害减免"]],
    ["VaalOversoulHigh", ["Perfect_Shadow_Construct", "射出闪电光束 · 射出冰缓冲击 · 巨石天降 · 猛击 · 猛击造成的点燃伤害总增 500% · 闪电光束的感电效果上限为 20%"]],
    ["VaalOversoulLow", ["Imperfect_Shadow_Construct", "射出闪电光束 · 射出冰缓冲击 · 巨石天降 · 猛击"]],
    ["VaalOversoulMid", ["Shadow_Construct", "射出闪电光束 · 射出冰缓冲击 · 巨石天降 · 猛击 · 猛击造成的点燃伤害总增 500%"]],
    ["VikingHigh", ["Perfect_Forest_Warrior", "旋风斩 · 使用熔岩裂缝 · 终结 · 周围友军获得猛攻"]],
    ["VikingLow", ["Imperfect_Forest_Warrior", "旋风斩 · 使用熔岩裂缝"]],
    ["VikingMid", ["Forest_Warrior", "旋风斩 · 使用熔岩裂缝 · 终结"]],
  ]);
  const number = new Intl.NumberFormat('zh-CN');
  const onRitual = () => /^\/ritual\/?$/.test(location.pathname);
  const character = () => localStorage.getItem('character_id') || '';
  const byName = (a, b) => a.localeCompare(b, 'zh-CN');
  const tierRank = tier => tiers.includes(tier) ? tiers.indexOf(tier) : tiers.length;
  const altarComplete = map => map.altars > 0 && map.completed >= map.altars;
  const resettable = map => altarComplete(map) && map.rerollsLeft > 0 && map.tribute >= map.rerollCost;
  let panel;
  const catalogJobs = new Map();
  let nativeRefresh;

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function button(label, action, disabled = false, title = '') {
    const node = element('button', label, 'ant-btn ant-btn-sm ant-btn-default');
    node.type = 'button';
    node.disabled = disabled;
    node.title = title;
    node.addEventListener('click', action);
    return node;
  }

  function isCurrent(view) {
    return view === panel && view.page.isConnected && onRitual() && view.character === character();
  }

  async function request(view, path, body) {
    if (body && view.packStopped) throw new Error('已停止后续操作');
    if (!isCurrent(view)) throw new Error('角色或页面已切换');
    const token = localStorage.getItem('token');
    if (!token) throw new Error('请先登录并选择角色');
    const headers = { Authorization: `Bearer ${token}` };
    if (view.character) headers.CharacterId = view.character;
    const options = { headers, cache: 'no-store', signal: AbortSignal.timeout(15000) };
    if (body) {
      headers['Content-Type'] = 'application/json';
      options.method = 'POST';
      options.body = JSON.stringify(body);
    }
    const response = await fetch('/api' + path, options);
    const result = await response.json().catch(() => null);
    if (!response.ok || result?.success !== true) {
      const error = new Error(result?.message || `请求失败（HTTP ${response.status}）`);
      error.rejected = result?.success === false && response.status < 500
        && ![401, 403, 429].includes(response.status);
      throw error;
    }
    return result.data;
  }

  async function readRitual(view) {
    const data = await request(view, '/ritual');
    if (!Array.isArray(data?.maps) || data.maps.some(map => !Array.isArray(map.favours))) {
      throw new Error('仪式列表格式异常');
    }
    return data;
  }

  function indexCatalog(items) {
    const index = new Map();
    for (const item of items) {
      for (const kind of ['key', 'name']) {
        const value = item[kind];
        if (!value) continue;
        const lookup = kind + ':' + value;
        if (!index.has(lookup)) index.set(lookup, []);
        index.get(lookup).push(item);
      }
    }
    return index;
  }

  function loadCatalog(view, key) {
    const catalog = view.catalogs[key];
    if (catalog.data || catalog.loading) return;
    catalog.loading = true;
    catalog.error = '';
    const token = localStorage.getItem('token');
    let job = catalogJobs.get(key);
    if (!job || job.token !== token || job.character !== view.character) {
      job = { token, character: view.character };
      job.promise = request(view, '/compendium/' + key).then(data => {
        if (!Array.isArray(data?.items) || !data.items.length) throw new Error('图鉴列表为空');
        return catalog.index(data.items);
      }).catch(error => {
        if (catalogJobs.get(key) === job) catalogJobs.delete(key);
        throw error;
      });
      catalogJobs.set(key, job);
    }
    job.promise.then(index => {
      catalog.data = index;
    }).catch(error => {
      catalog.error = error.message;
    }).finally(() => {
      catalog.loading = false;
      if (isCurrent(view)) render(view);
    });
  }

  function loadCatalogs(view) {
    for (const key of Object.keys(view.catalogs)) loadCatalog(view, key);
  }

  function itemInfo(favour) {
    const { unidentifiedEquipment: unknown, equipment, gem, map, corpse } = favour;
    if (equipment) return { name: equipment.name || equipment.baseName, unique: equipment.rarity === 4,
      detail: [equipment.name !== equipment.baseName && equipment.baseName, equipment.itemLevel && `物等 ${equipment.itemLevel}`].filter(Boolean).join(' · ') };
    if (unknown) {
      const unique = unknown.rarity === 4;
      const name = unique && unknown.uniqueName || unknown.baseName;
      return { name, unique,
        detail: [name !== unknown.baseName && unknown.baseName, `未鉴定${({ 2: '魔法', 3: '稀有', 4: '暗金' })[unknown.rarity] || '装备'}`,
          unknown.itemTier && `${unknown.itemTier} 阶`].filter(Boolean).join(' · ') };
    }
    if (gem) return { name: gem.name, detail: [gem.level && `${gem.level} 级`, gem.quality && `品质 ${gem.quality}%`, gem.corrupted && '已腐化'].filter(Boolean).join(' · ') };
    if (map) return { name: map.baseMap?.name || map.displayName || '地图',
      detail: [map.tier && `T${map.tier}`, map.displayName !== map.baseMap?.name && map.displayName].filter(Boolean).join(' · ') };
    if (corpse) return { name: corpse.name, detail: `${corpse.level ? `${corpse.level} 级` : ''}灵柩` };
    return { name: favour.name || (favour.kind === 'ritualSplinters' ? '驱灵裂片' : '恩典') };
  }

  function currencySectionOf(favour, name) {
    const id = Number(favour.currency);
    const section = currencySections.find(([, , ids]) => ids.some(entry =>
      Array.isArray(entry) ? entry[0] <= id && id <= entry[1] : entry === id));
    if (section) return section[0];
    const named = namedCurrencySections.find(([, pattern]) => pattern.test(name));
    return named?.[0] || (favour.currency != null ? 'normal' : '');
  }

  function categoryOf(favour, name, currencySection) {
    if (omenEffects.has(Number(favour.currency))) return 'omen';
    if (favour.kind === 'ritualSplinters' || /驱灵法器|浸血法器|驱灵裂片/.test(name)) return 'vessel';
    if (favour.corpse) return 'corpse';
    const rarity = (favour.equipment || favour.unidentifiedEquipment)?.rarity;
    if (rarity === 4) return 'unique';
    if (favour.stack?.divinationCard) return 'divination';
    if (favour.gem) return 'gem';
    if (favour.map) return 'map';
    if (rarity === 3) return 'rare';
    if ((favour.currency != null || favour.stack) && name.endsWith('预兆')) return 'omen';
    if (currencySection) return 'currency';
    return 'other';
  }

  function groupKey(map, favour) {
    const individual = JSON.stringify(['offer', map.mapInstanceId, favour.id]);
    if (favour.equipment?.baseId) {
      const { id, characterId, ...details } = favour.equipment;
      return JSON.stringify(['equipment', details]);
    }
    if (favour.unidentifiedEquipment || favour.equipment) return individual;
    if (favour.currency != null) return JSON.stringify(['currency', String(favour.currency)]);
    if (favour.kind === 'ritualSplinters') return 'ritualSplinters';
    if (favour.stack?.itemId) return JSON.stringify(['stack', favour.stack.itemId, !!favour.stack.divinationCard]);
    if (favour.gem?.skillId) return JSON.stringify(['gem', favour.gem]);
    if (favour.corpse?.baseItem) {
      const { baseItem, monsterId, level } = favour.corpse;
      return JSON.stringify(['corpse', baseItem, monsterId, level]);
    }
    if (favour.map?.baseMap?.id) {
      const { id, characterId, ...details } = favour.map;
      return JSON.stringify(['map', details]);
    }
    return individual;
  }

  function offerQuantity(favour) {
    return favour.count > 0 ? favour.count : 1;
  }

  function withQuantity(name, quantity) {
    return `${name} ×${number.format(quantity)}`;
  }

  function uniqueTier(catalog, favour) {
    const unique = favour.equipment || favour.unidentifiedEquipment;
    if (!catalog || unique?.rarity !== 4) return '';
    const name = favour.equipment ? unique.name : unique.uniqueName;
    const matches = catalog.get('key:' + unique.uniqueKey) || catalog.get('name:' + name) || catalog.get('key:' + name);
    if (!matches) return '';
    const sameBase = matches.filter(item => unique.baseId ? item.baseId === unique.baseId : item.baseName === unique.baseName);
    const possible = sameBase.length ? sameBase : matches;
    const tier = possible[0].dustTier;
    return tiers.includes(tier) && possible.every(item => item.dustTier === tier) ? tier : '';
  }

  function corpseVariants(corpse) {
    const base = corpse.baseItem?.split('/').at(-1);
    const monster = corpse.monsterId?.split('/').at(-1);
    const currentId = corpseSkills.has(base) ? base : monster;
    if (!corpseSkills.has(currentId)) return [];
    const family = currentId.replace(/(?:Low|Mid|High)$/, '');
    const variants = family === currentId ? [[currentId, '当前']]
      : [[family + 'Low', '残次'], [family + 'Mid', '普通'], [family + 'High', '完美']];
    return variants.filter(([id]) => corpseSkills.has(id)).map(([id, label]) => {
      const [source, skills] = corpseSkills.get(id);
      return { label, skills, source, current: currentId === id };
    });
  }

  function renderCorpseVariants(item, variants) {
    if (!variants.length) {
      item.append(element('div', '图鉴暂无该灵柩的技能资料', 'fra-muted'));
      return;
    }
    item.append(element('div', '灵体技能与特性', 'fra-muted'));
    const list = element('ul', null, 'fra-corpse-variants');
    for (const { label, skills, source, current } of variants) {
      const row = element('li', null, current ? 'fra-corpse-current' : '');
      const grade = element('strong', current && label !== '当前' ? `${label}（当前）` : label);
      const link = element('a', '编年史', 'fra-corpse-source');
      link.href = 'https://poedb.tw/cn/' + source;
      link.setAttribute('aria-label', `${label}灵柩编年史`);
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      row.append(grade, element('span', skills), link);
      list.append(row);
    }
    item.append(list);
  }

  function rewardDetail(view, favour, category) {
    if (category === 'omen') return omenEffects.get(Number(favour.currency)) || '暂无已核对的预兆效果';
    if (category !== 'divination') return '';
    const catalog = view.catalogs['divination-cards'];
    if (catalog.error) return '命运卡图鉴读取失败，可点「重读图鉴」';
    if (catalog.loading) return '正在读取兑换奖励…';
    const card = catalog.data?.get(favour.stack.itemId);
    if (!card?.rewardText?.trim()) return '图鉴暂无兑换奖励';
    const quantity = card.stackSize > 0 ? `集齐 ${number.format(card.stackSize)} 张兑换` : '兑换';
    return `${quantity} ${card.rewardText.trim().replace(/\s*\r?\n\s*/g, ' · ')}`;
  }

  function mapLabel(map, index) {
    return `地图 ${index + 1} · ${map.mapName}${map.runeName ? ` · ${map.runeName}` : ''}`;
  }

  function uniqueTierBadge(catalog, tier) {
    const text = tier || (catalog.error ? '分级读取失败' : catalog.loading ? '读取分级…' : '未分级');
    const badge = element('span', text, `fra-tier fra-tier-${tierRank(tier)}`);
    badge.title = catalog.error ? '可点「重读图鉴」' : '百科图鉴粉尘分级';
    return badge;
  }

  function disabledReason(data, map, favour, action) {
    if (action === 'defer' && favour.deferCost == null) return '此恩典无法延时';
    if (action === 'defer' && data.deferred >= data.maxDeferred) return '延时栏已满';
    const cost = action === 'defer' ? favour.deferCost : favour.cost;
    return map.tribute < cost ? '该地图贡品不足' : '';
  }

  function visibleGroups(view) {
    const groups = new Map();
    const sectionPriorities = new Map();
    const query = view.search.value.trim().toLowerCase();
    for (const [index, map] of view.data.maps.entries()) {
      if (view.map.value && map.mapInstanceId !== view.map.value) continue;
      for (const favour of map.favours) {
        const info = itemInfo(favour);
        const name = info.name || '';
        const section = (favour.currency != null || (favour.stack && !favour.stack.divinationCard))
          ? currencySectionOf(favour, name) : '';
        const category = categoryOf(favour, name, section);
        if (view.category.value && category !== view.category.value
            && !(category === 'currency' && view.category.value === 'currency:' + section)) continue;
        const tier = uniqueTier(view.catalogs.uniques.data, favour);
        const reward = rewardDetail(view, favour, category);
        const variants = favour.corpse ? corpseVariants(favour.corpse) : [];
        const currentCorpse = variants.find(variant => variant.current);
        if (query && ![info.name, info.detail, tier, reward, currentCorpse?.skills, currentCorpse?.label]
          .some(value => value?.toLowerCase().includes(query))) continue;
        const priority = currencyPriority.get(Number(favour.currency)) ?? currencyPriority.size;
        if (category === 'currency') {
          const best = sectionPriorities.get(section) ?? currencyPriority.size;
          sectionPriorities.set(section, Math.min(best, priority));
        }
        const key = groupKey(map, favour);
        const group = groups.get(key) || { info, category, section, priority, tier, reward, variants, entries: [], quantity: 0 };
        group.entries.push({ map, index, favour });
        group.quantity += offerQuantity(favour);
        groups.set(key, group);
      }
    }
    return [...groups.values()].sort((a, b) => categoryRank.get(a.category) - categoryRank.get(b.category)
      || (a.category === 'currency' ? sectionPriorities.get(a.section) - sectionPriorities.get(b.section)
        || currencyRank.get(a.section) - currencyRank.get(b.section) || a.priority - b.priority : 0)
      || tierRank(a.tier) - tierRank(b.tier)
      || byName(a.info.name || '', b.info.name || ''));
  }

  function purchasePlan(entries) {
    const budgets = new Map();
    return entries.filter(({ map, favour }) => {
      const budget = budgets.get(map.mapInstanceId) ?? map.tribute;
      if (favour.cost == null || budget < favour.cost) return false;
      budgets.set(map.mapInstanceId, budget - favour.cost);
      return true;
    });
  }

  function offerActions(view, { map, favour }, name) {
    const actions = element('div', null, 'fra-actions');
    for (const [action, label, cost] of [['claim', '购买', favour.cost], ['defer', '延时', favour.deferCost]]) {
      if (cost == null) continue;
      const reason = disabledReason(view.data, map, favour, action);
      actions.append(button(`${label} ${number.format(cost)}`, () => changeFavour(view, map, favour, action),
        view.busy || !!reason, reason || `${label}${name}，消耗 ${number.format(cost)} 贡品`));
    }
    return actions;
  }

  function offerSource({ map, index, favour }, quantities) {
    const source = element('div');
    source.append(element('div', mapLabel(map, index)), element('div', [
      `可用 ${number.format(map.tribute)} 贡品`,
      quantities && `本笔 ×${number.format(offerQuantity(favour))}`,
      favour.deferrals > 0 && `已延时 ${favour.deferrals} 次`
    ].filter(Boolean).join(' · '), 'fra-muted'));
    return source;
  }

  function mergedOffers(view, group) {
    const { entries, info } = group;
    const details = element('details', null, 'fra-offers');
    const mapCount = new Set(entries.map(({ map }) => map.mapInstanceId)).size;
    details.append(element('summary', `${entries.length} 笔恩典 · ${mapCount} 张地图`));
    for (const entry of entries) {
      const row = element('div', null, 'fra-offer');
      row.append(offerSource(entry, true), offerActions(view, entry, info.name));
      details.append(row);
    }
    return details;
  }

  function renderRows(view) {
    const { data, list } = view;
    const rows = document.createDocumentFragment();
    if (!data) {
      list.replaceChildren();
      return;
    }
    let previousCategory;
    let previousSection;
    for (const group of visibleGroups(view)) {
      const { info, category, section, tier, reward, variants, entries, quantity } = group;
      if (category !== previousCategory) {
        const heading = element('li', null, 'fra-category');
        heading.append(element('h3', categories[categoryRank.get(category)][1]));
        rows.append(heading);
        previousCategory = category;
      }
      if (category === 'currency' && section !== previousSection) {
        const heading = element('li', null, 'fra-currency-section');
        heading.append(element('h4', currencySections[currencyRank.get(section)][1]));
        rows.append(heading);
        previousSection = section;
      }
      const [{ favour }] = entries;
      const row = element('li', null, 'fra-row');
      const item = element('div');
      const name = info.name || '恩典';
      const merged = entries.length > 1;
      item.append(element('strong', merged || favour.count > 0 ? withQuantity(name, quantity) : name,
        info.unique ? 'fra-unique' : ''));
      if (info.unique) item.append(uniqueTierBadge(view.catalogs.uniques, tier));
      if (info.detail) item.append(element('div', info.detail, 'fra-muted'));
      if (favour.corpse) renderCorpseVariants(item, variants);
      else if (reward) item.append(element('div', reward, 'fra-reward'));
      if (merged) {
        const plan = purchasePlan(entries);
        const cost = plan.reduce((total, entry) => total + entry.favour.cost, 0);
        const label = !plan.length ? '贡品不足' : plan.length === entries.length ? '购买全部'
          : `购买可领取（${plan.length}/${entries.length} 笔）`;
        const actions = element('div', null, 'fra-actions');
        actions.append(button(plan.length ? `${label} ${number.format(cost)}` : label,
          () => claimGroup(view, name, plan), view.busy || !plan.length,
          plan.length ? `逐笔领取 ${plan.length} 笔，共 ${number.format(cost)} 贡品` : '各地图已无足够贡品'));
        row.append(item, mergedOffers(view, group), actions);
      } else {
        row.append(item, offerSource(entries[0], false), offerActions(view, entries[0], name));
      }
      rows.append(row);
    }
    if (!rows.childElementCount) rows.append(element('li',
      view.search.value.trim() || view.category.value ? '没有匹配的恩典' : '目前没有已揭示的恩典', 'fra-empty'));
    list.replaceChildren(rows);
  }

  function render(view) {
    view.root.setAttribute('aria-busy', String(view.busy));
    view.reload.disabled = view.busy;
    view.catalogRetry.hidden = !Object.values(view.catalogs).some(catalog => catalog.error);
    const maps = view.data?.maps || [];
    const selected = view.map.value;
    view.map.replaceChildren(new Option('全部地图', ''), ...maps.map((map, i) =>
      new Option(mapLabel(map, i), map.mapInstanceId)));
    if (maps.some(map => map.mapInstanceId === selected)) view.map.value = selected;
    const targets = maps.filter(resettable);
    const cost = targets.reduce((sum, map) => sum + map.rerollCost, 0);
    view.reset.disabled = view.busy || !targets.length;
    view.reset.textContent = targets.length ? `一键重置所有恩典（${targets.length} 张）` : '一键重置所有恩典';
    const incomplete = maps.filter(map => !altarComplete(map)).length;
    view.resetCost.textContent = [
      targets.length && `各重置一次 · 合计 ${number.format(cost)} 贡品`,
      incomplete && `跳过 ${incomplete} 张祭坛未完成的地图`
    ].filter(Boolean).join(' · ');
    const visibleMaps = maps.filter(map => !view.map.value || map.mapInstanceId === view.map.value);
    const total = visibleMaps.reduce((sum, map) => sum + map.favours.length, 0);
    const hidden = visibleMaps.reduce((sum, map) => sum + (map.hiddenFavours || 0), 0);
    view.summary.textContent = view.data ? [
      `${total} 件已揭示`, hidden && `${hidden} 件待完成更多祭坛后揭示`,
      `延时 ${view.data.deferred}/${view.data.maxDeferred}`
    ].filter(Boolean).join(' · ') : '';
    renderRows(view);
  }

  function refreshNative(page) {
    const control = Array.from(page.querySelectorAll('.league-header-actions button'))
      .find(node => node.textContent.trim() === '刷新');
    if (control && !control.disabled && page.getAttribute('aria-busy') !== 'true') {
      nativeRefresh = page;
      control.click();
    }
  }

  function run(view, waiting, work, writes = false) {
    if (!writes) return runRitual(view, waiting, work, false);
    return packTasks.run('ritual', {
      title: '驱灵仪式', nodes: [view.status, view.summary],
      cancel: () => { view.packStopped = true; }
    }, async () => {
      view.packStopped = false;
      try { await runRitual(view, waiting, work, true); }
      finally { view.packStopped = false; }
    });
  }

  async function runRitual(view, waiting, work, writes) {
    if (view.busy || !isCurrent(view)) return;
    view.busy = true;
    view.status.textContent = waiting;
    render(view);
    let message;
    try {
      message = await work();
    } catch (error) {
      message = error.message;
    } finally {
      if (isCurrent(view)) {
        if (writes) {
          try {
            view.data = await readRitual(view);
          } catch (error) {
            view.data = null;
            message += `；回读失败，请刷新列表（${error.message}）`;
          }
        }
        if (isCurrent(view)) {
          view.busy = false;
          view.status.textContent = message;
          render(view);
          if (writes) refreshNative(view.page);
        }
      }
    }
  }

  function reload(view) {
    return run(view, '正在读取仪式列表…', async () => {
      view.data = null;
      view.data = await readRitual(view);
      loadCatalogs(view);
      return '';
    });
  }

  function offerIssue(data, map, favour, action) {
    const currentMap = data.maps.find(item => item.mapInstanceId === map.mapInstanceId);
    const current = currentMap?.favours.find(item => item.id === favour.id);
    if (!current || JSON.stringify(current) !== JSON.stringify(favour)) return '该恩典已变化';
    return disabledReason(data, currentMap, current, action);
  }

  function changeFavour(view, map, favour, action) {
    const label = action === 'claim' ? '购买' : '延时';
    return run(view, `正在${label}…`, async () => {
      const latest = await readRitual(view);
      const reason = offerIssue(latest, map, favour, action);
      if (reason) return reason;
      try {
        await request(view, `/ritual/${action}`, { mapInstanceId: map.mapInstanceId, favourId: favour.id });
        return `${label}成功 · ${itemInfo(favour).name}`;
      } catch (error) {
        if (error.rejected) return `${label}失败 · ${error.message}`;
        return `无法确认${label}结果，请核对更新后的列表（${error.message}）`;
      }
    }, true);
  }

  function claimGroup(view, name, plan) {
    return run(view, `正在逐笔购买 ${name}…`, async () => {
      let purchased = 0;
      let quantity = 0;
      const issues = new Map();
      let stopped = '';
      function recordIssue(reason) {
        issues.set(reason, (issues.get(reason) || 0) + 1);
      }
      for (const { map, favour } of plan) {
        if (view.packStopped) break;
        let latest;
        try {
          latest = await readRitual(view);
        } catch (error) {
          stopped = `读取仪式失败，已停止后续购买（${error.message}）`;
          break;
        }
        const reason = offerIssue(latest, map, favour, 'claim');
        if (reason) {
          recordIssue(reason);
          continue;
        }
        try {
          await request(view, '/ritual/claim', { mapInstanceId: map.mapInstanceId, favourId: favour.id });
          purchased++;
          quantity += offerQuantity(favour);
          view.status.textContent = `已购买 ${purchased}/${plan.length} 笔 · ${withQuantity(name, quantity)}`;
        } catch (error) {
          if (error.rejected) {
            recordIssue(error.message);
            continue;
          }
          stopped = `无法确认本笔结果，已停止后续购买（${error.message}）`;
          break;
        }
      }
      return [`已购买 ${purchased}/${plan.length} 笔 · ${withQuantity(name, quantity)}`,
        ...Array.from(issues, ([reason, count]) => `${reason}（${count} 笔）`), stopped].filter(Boolean).join('；');
    }, true);
  }

  function resetAll(view) {
    const targets = view.data.maps.filter(resettable);
    return run(view, '正在重置恩典…', async () => {
      const latest = await readRitual(view);
      let completed = 0;
      const issues = [];
      for (const target of targets) {
        if (view.packStopped) break;
        if (!isCurrent(view)) break;
        const index = latest.maps.findIndex(map => map.mapInstanceId === target.mapInstanceId);
        const map = latest.maps[index];
        const label = map ? mapLabel(map, index) : target.mapName;
        if (!map || !resettable(map) || map.rerollCost !== target.rerollCost || map.rerollsLeft !== target.rerollsLeft
            || JSON.stringify(map.favours) !== JSON.stringify(target.favours)) {
          issues.push(`${label}状态已变化`);
          continue;
        }
        try {
          await request(view, '/ritual/reroll', { mapInstanceId: map.mapInstanceId });
          completed++;
          view.status.textContent = `已重置 ${completed}/${targets.length} 张地图…`;
        } catch (error) {
          issues.push(`${label} · ${error.message}`);
          if (!error.rejected) {
            issues.push('响应无法确认，批量操作已停止，请核对更新后的列表');
            break;
          }
        }
      }
      return [`已重置 ${completed}/${targets.length} 张地图`, ...issues].join('；');
    }, true);
  }

  function mount(page) {
    const root = element('section', null, rootClass);
    root.setAttribute('aria-label', '驱灵仪式助手');
    const heading = element('header', null, 'fra-bar');
    const filters = element('div', null, 'fra-bar');
    const catalogs = {
      uniques: { index: indexCatalog },
      'divination-cards': { index: items => new Map(items.map(item => [item.id, item])) }
    };
    const view = { page, root, character: character(), busy: false, catalogs };
    view.reload = button('刷新列表', () => reload(view));
    view.reset = button('', () => resetAll(view), true, '祭坛已完成且可重置的地图各重置一次');
    view.resetCost = element('span', null, 'fra-muted');
    view.catalogRetry = button('重读图鉴', () => { loadCatalogs(view); render(view); });
    heading.append(view.reset, view.resetCost, view.reload, view.catalogRetry);
    view.map = element('select');
    view.map.setAttribute('aria-label', '筛选地图');
    view.category = element('select');
    view.category.setAttribute('aria-label', '筛选分类');
    view.category.append(new Option('全部分类', ''));
    for (const [key, name] of categories) {
      view.category.append(new Option(name, key));
      if (key !== 'currency') continue;
      const subgroup = element('optgroup');
      subgroup.label = '通货子类';
      subgroup.append(...currencySections.map(([sectionKey, label]) => new Option(label, 'currency:' + sectionKey)));
      view.category.append(subgroup);
    }
    view.search = element('input');
    view.search.type = 'search';
    view.search.placeholder = '搜索物品、分级、技能或奖励';
    view.search.setAttribute('aria-label', view.search.placeholder);
    view.map.addEventListener('change', () => {
      render(view);
      view.list.scrollTop = 0;
    });
    view.category.addEventListener('change', () => {
      renderRows(view);
      view.list.scrollTop = 0;
    });
    view.search.addEventListener('input', () => {
      renderRows(view);
      view.list.scrollTop = 0;
    });
    view.summary = element('span', null, 'fra-muted');
    filters.append(view.category, view.map, view.search, view.summary);
    view.status = element('p', null, 'fra-status');
    view.status.setAttribute('role', 'status');
    view.list = element('ul', null, 'fra-list');
    view.list.setAttribute('aria-label', '恩典列表');
    view.list.tabIndex = 0;
    root.append(heading, filters, view.status, view.list);
    packPanel(root, '驱灵仪式助手');
    view.reset.classList.add('ant-btn-dangerous');
    const header = page.querySelector('.league-header');
    if (header) header.after(root);
    else page.prepend(root);
    panel = view;
    reload(view);
  }

  

  function syncPage() {
    const page = onRitual() ? document.querySelector('.ritual-page') : null;
    if (panel && (panel.page !== page || panel.character !== character())) {
      if (nativeRefresh === panel.page) nativeRefresh = null;
      panel.root.remove();
      panel = null;
    }
    if (page && !panel) mount(page);
  }

  new MutationObserver(records => {
    const previous = panel;
    syncPage();
    if (!panel || panel !== previous) return;
    const finished = records.some(record => record.target === panel.page && record.attributeName === 'aria-busy'
      && record.oldValue === 'true' && panel.page.getAttribute('aria-busy') === 'false');
    if (!finished) return;
    if (nativeRefresh === panel.page) nativeRefresh = null;
    else if (!panel.busy) reload(panel);
  }).observe(document.body, { childList: true, subtree: true, attributes: true,
    attributeOldValue: true, attributeFilter: ['aria-busy'] });
  addEventListener('popstate', syncPage);
  addEventListener('storage', syncPage);
  syncPage();
})();
} catch (error) {
  console.error('[玩法整合包] FPOE 驱灵仪式助手 初始化失败', error);
}

// FPOE先驱纹章自动兑换.user.js · 0.1.0
try {
(() => {
  'use strict';

  const selector = '.trade-panel .precursor-gear';
  const groups = ['高山', '草原', '山谷'];
  const names = groups.map(group => ['阿克莱', '乌扎萨', '普藤博'].map(family => family + '的' + group));
  const selection = ['', '', ''];
  let panel;
  let batch;
  let scanQueued = false;

  

  function session() {
    return { token: localStorage.getItem('token'), character: localStorage.getItem('character_id') };
  }

  function sameSession(expected) {
    const current = session();
    return current.character === expected.character && current.token === expected.token;
  }

  async function request(path, current, body) {
    if (!current.token || !current.character || !sameSession(current)) {
      throw new Error('请登录当前角色后刷新库存。');
    }
    const headers = { Authorization: 'Bearer ' + current.token, CharacterId: current.character };
    const options = { headers, cache: 'no-store', signal: AbortSignal.timeout(20000) };
    if (body) {
      headers['Content-Type'] = 'application/json';
      options.method = 'POST';
      options.body = JSON.stringify(body);
    }
    const response = await fetch('/api/shop/recipes/' + path, options);
    if (response.status === 401) throw new Error('登录状态已失效。');
    if (response.status >= 500) throw new Error(`服务端返回 HTTP ${response.status}。`);
    const result = await response.json();
    if (!response.ok || result?.success !== true || result.temporary) {
      throw new Error(result?.message || `商店请求失败（HTTP ${response.status}）。`);
    }
    return result.data;
  }

  async function readStock(current) {
    const data = await request('materials', current);
    if (!Array.isArray(data?.equipment)) throw new Error('商店材料列表格式异常。');
    const stock = new Map(names.flat().map(name => [name, []]));
    const seen = new Set();
    for (const item of data.equipment) {
      if (!Number.isInteger(item?.precursorGroup) || !names[item.precursorGroup]?.includes(item.name) || item.rarity !== 4
        || typeof item.id !== 'string' || !item.id || seen.has(item.id)) continue;
      seen.add(item.id);
      stock.get(item.name).push(item);
    }
    for (const rings of stock.values()) {
      rings.sort((a, b) => Number(Boolean(a.corrupted || a.foulborn))
        - Number(Boolean(b.corrupted || b.foulborn)));
    }
    return stock;
  }

  function isCurrent(ui, current) {
    return panel === ui && ui.root.isConnected && ui.gear.matches(selector)
      && ui.gear.getClientRects().length > 0 && location.href === ui.url && sameSession(current);
  }

  function selectedRings(ui) {
    return selection.map(name => ui.stock?.get(name) || []);
  }

  function limit(ui) {
    return Math.min(...selectedRings(ui).map(rings => rings.length));
  }

  function render(ui) {
    const available = limit(ui);
    const active = batch?.ui === ui ? batch : null;
    const busy = Boolean(batch || ui.loading);
    ui.selects.forEach(select => {
      select.disabled = busy;
      for (const option of Array.from(select.options).slice(1)) {
        const count = ui.stock?.get(option.value)?.length;
        option.textContent = count === undefined ? option.value : `${option.value}（${count}）`;
      }
    });
    ui.capacity.textContent = selection.every(Boolean) && ui.stock
      ? `此组合最多可兑换 ${available} 组` : '请选择高山、草原和山谷各一种。';
    ui.count.max = String(Math.max(1, available));
    ui.count.disabled = busy;
    ui.useMax.disabled = busy || !available;
    ui.refresh.disabled = busy;
    ui.start.disabled = busy || !available || !ui.count.validity.valid;
    ui.start.hidden = Boolean(active);
    ui.stop.hidden = !active;
    ui.stop.disabled = Boolean(active?.stopped);
  }

  async function refresh(ui) {
    const current = session();
    ui.stock = null;
    ui.loading = true;
    ui.status.textContent = '读取背包和储藏箱…';
    render(ui);
    try {
      const stock = await readStock(current);
      if (!isCurrent(ui, current)) throw new Error('角色或兑换页面已切换。');
      ui.stock = stock;
      ui.status.textContent = '';
    } catch (error) {
      ui.status.textContent = '读取库存失败：' + error.message;
    } finally {
      ui.loading = false;
      render(ui);
    }
  }

  function exchange(ui) {
    return packTasks.run('rings', {
      title: '先驱纹章兑换', nodes: [ui.status, ui.capacity], anchor: ui.root, cancel: () => ui.stop.click()
    }, () => exchangeRings(ui));
  }

  async function exchangeRings(ui) {
    if (batch || ui.loading || ui.start.disabled || document.hidden) return;
    const current = session();
    const count = ui.count.valueAsNumber;
    const run = { ui, stopped: false, done: 0 };
    batch = run;
    ui.status.textContent = '核对当前库存…';
    render(ui);
    let submitted = false;
    try {
      ui.stock = await readStock(current);
      if (run.stopped || document.hidden || !isCurrent(ui, current)) {
        ui.stock = null;
        ui.status.textContent = '兑换已取消。';
        return;
      }
      if (count > limit(ui)) {
        ui.status.textContent = `库存已变化，此组合最多可兑换 ${limit(ui)} 组。`;
        return;
      }
      const rings = selectedRings(ui).map(items => items.slice(0, count));
      const materials = rings.flat();
      const stored = materials.filter(item => item.inStorage).length;
      const special = materials.filter(item => item.corrupted || item.foulborn).length;
      const details = special ? `，其中有 ${special} 枚已腐化或秽生戒指` : '';
      const summary = selection.map(name => `${name} × ${count}`).join('\n');
      if (!window.confirm(`兑换先驱的纹章 × ${count}？\n${summary}\n`
        + `共消耗背包 ${materials.length - stored} 枚、储藏箱 ${stored} 枚${details}。`)) {
        ui.status.textContent = '兑换已取消。';
        return;
      }
      for (let index = 0; index < count; index += 1) {
        if (run.stopped || document.hidden || !isCurrent(ui, current)) break;
        ui.status.textContent = `已兑换 ${run.done}/${count} 组，正在提交第 ${index + 1} 组…`;
        submitted = true;
        await request('trade', current, {
          recipeId: 'precursors_emblem', equipmentIds: rings.map(items => items[index].id),
          skillStoneIds: [], currencies: {},
        });
        run.done += 1;
      }
      ui.status.textContent = run.done === count
        ? `兑换完成，已兑换 ${count} 组先驱的纹章。` : `已停止，确认兑换 ${run.done}/${count} 组。`;
    } catch (error) {
      ui.status.textContent = submitted
        ? `兑换已停止，确认成功 ${run.done}/${count} 组。请核对最后一组。原因：${error.message}`
        : '兑换前核对失败：' + error.message;
    } finally {
      if (submitted) {
        ui.stock = null;
        if (isCurrent(ui, current)) {
          try {
            ui.stock = await readStock(current);
            if (!isCurrent(ui, current)) ui.stock = null;
          } catch {
            ui.status.textContent += ' 库存刷新失败。';
          }
        }
      }
      batch = null;
      render(ui);
      if (panel && panel !== ui) render(panel);
    }
  }

  function element(tag, text = '', props = {}) {
    return Object.assign(document.createElement(tag), { textContent: text }, props);
  }

  function mount(card, gear) {
    const root = element('section', '', { className: 'fpoe-precursor-batch' });
    const fields = element('div', '', { className: 'precursor-materials' });
    const selects = groups.map((group, index) => {
      const label = element('label', group);
      const select = element('select');
      select.append(new Option('请选择', ''), ...names[index].map(name => new Option(name, name)));
      select.value = selection[index];
      select.addEventListener('change', () => {
        selection[index] = select.value;
        render(ui);
      });
      label.append(select);
      fields.append(label);
      return select;
    });
    const controls = element('div', '', { className: 'precursor-controls' });
    const countLabel = element('label', '兑换组数');
    const count = element('input', '', { type: 'number', value: '1', min: '1', step: '1', required: true });
    const useMax = element('button', '用满库存', { type: 'button' });
    const refreshButton = element('button', '刷新库存', { type: 'button' });
    const start = element('button', '自动兑换', { type: 'button', className: 'precursor-start' });
    const stop = element('button', '停止兑换', { type: 'button' });
    const capacity = element('output');
    const status = element('output');
    const ui = { root, gear, url: location.href, selects, count, useMax, refresh: refreshButton,
      start, stop, capacity, status, stock: null, loading: false };
    count.addEventListener('input', () => render(ui));
    useMax.addEventListener('click', () => { count.value = String(limit(ui)); render(ui); });
    refreshButton.addEventListener('click', () => refresh(ui));
    start.addEventListener('click', () => exchange(ui));
    stop.addEventListener('click', () => {
      if (batch?.ui !== ui) return;
      batch.stopped = true;
      status.textContent = '正在停止，等待已发出的请求返回…';
      render(ui);
    });
    countLabel.append(count);
    controls.append(countLabel, useMax, refreshButton, start, stop);
    status.setAttribute('role', 'status');
    root.append(fields, capacity, controls, status);
    packPanel(root, '先驱的纹章自动兑换', stop);
    card.append(root);
    return ui;
  }

  function scan() {
    if (panel && (!panel.root.isConnected || !panel.gear.matches(selector)
      || !panel.gear.getClientRects().length || location.href !== panel.url)) {
      if (batch?.ui === panel) batch.stopped = true;
      panel.root.remove();
      panel = null;
    }
    if (panel) return;
    const gear = document.querySelector(selector);
    if (!gear?.getClientRects().length) return;
    panel = mount(gear.closest('.trade-panel'), gear);
    void refresh(panel);
  }

  new MutationObserver(() => {
    if (scanQueued) return;
    scanQueued = true;
    requestAnimationFrame(() => {
      scanQueued = false;
      scan();
    });
  }).observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && batch) batch.stopped = true;
  });
  scan();
})();
} catch (error) {
  console.error('[玩法整合包] FPOE 先驱的纹章自动兑换 初始化失败', error);
}

// FPOE命运卡连续兑换.user.js · 0.1.0
try {
(() => {
  'use strict';

  const cardsUrl = '/api/divination-cards';
  // 0.1.0 全部开启按最新库存分批进行，尾批按余数开启，429 冷却后重试同一批。
  const deckBatchSize = 100;
  const deckButtonSelector = '.divination-deck + button';
  const concurrency = 3;
  const buttonClass = 'fpoe-card-batch';
  const rowSelector = '.divination-card';
  const actionGroupSelector = '.divination-actions';
  const oldExchangeSelector = 'button.divination-action';
  let active = null;
  let currentPanel = null;
  let refreshCharacter = null;
  let scanQueued = false;
  let notice = null;

  const style = document.createElement('style');
  style.textContent = `
    .divination .divination-card:has(> .fpoe-card-batch) {
      grid-template-columns: 20px minmax(80px,max-content) max-content minmax(0,1fr) max-content max-content;
    }
    @media (width <= 640px) {
      .divination .divination-card:has(> .fpoe-card-batch) {
        grid-template-columns: 20px minmax(0,1fr) max-content max-content max-content;
      }
    }
    .fpoe-card-batch { white-space: nowrap; }
    .fpoe-card-batch-notice {
      position: fixed; right: 16px; bottom: 16px; z-index: 1000;
      max-width: min(400px, calc(100vw - 32px)); padding: 8px 12px;
      border: 1px solid var(--border-color, #555); border-radius: 4px;
      background: var(--main-bg-color, #232323); color: var(--main-text-color, #eee);
      font-size: 13px; pointer-events: none;
    }
  `;
  document.head.append(style);

  function showNotice(message) {
    notice?.remove();
    const output = document.createElement('output');
    output.className = 'fpoe-card-batch-notice';
    output.setAttribute('role', 'status');
    output.textContent = message;
    document.body.append(output);
    notice = output;
    window.setTimeout(() => output.remove(), 6500);
  }

  function characterId() {
    return localStorage.getItem('character_id');
  }

  class RateLimitError extends Error {
    constructor(header) {
      super('请求限流（429）');
      const seconds = Number(header);
      this.wait = Number.isFinite(seconds) ? seconds * 1000 : Date.parse(header) - Date.now();
    }
  }

  async function request(path, id, body) {
    const token = localStorage.getItem('token');
    if (!token || characterId() !== id) throw new Error('登录或角色已切换');
    const headers = { Authorization: `Bearer ${token}`, CharacterId: id };
    const options = { headers, cache: 'no-store' };
    if (body) {
      headers['Content-Type'] = 'application/json';
      options.method = 'POST';
      options.body = JSON.stringify(body);
    }
    const response = await fetch(path, options);
    if (response.status === 429) throw new RateLimitError(response.headers.get('Retry-After'));
    if (response.status === 401) throw new Error('登录状态已失效');
    if (response.status >= 500) throw new Error(`服务端返回 HTTP ${response.status}`);
    const result = await response.json();
    if (result?.temporary || typeof result?.success !== 'boolean') {
      throw new Error(result?.message || '接口返回格式异常');
    }
    if (!response.ok && result.success) throw new Error(`接口返回 HTTP ${response.status}`);
    return result;
  }

  function isVisible(panel) {
    return Boolean(panel?.isConnected && panel.getClientRects().length
      && !panel.closest('[hidden], [aria-hidden="true"], .ant-tabs-tabpane-hidden')
      && getComputedStyle(panel).visibility === 'visible');
  }

  function isCurrent(run) {
    return !document.hidden && location.href === run.url && characterId() === run.character
      && run.row.contains(run.button) && isVisible(run.panel);
  }

  function rowActions(row) {
    const group = row.querySelector(`:scope > ${actionGroupSelector}`);
    if (!group) {
      const exchange = row.querySelector(oldExchangeSelector);
      return { exchange, anchor: exchange };
    }

    let exchange = null;
    let gamble = null;
    for (const button of group.querySelectorAll(':scope > button')) {
      const label = button.textContent.replace(/\s+/g, '');
      if (label === '兑换') exchange = button;
      if (label === '赌注') gamble = button;
    }
    return { exchange, anchor: gamble || exchange };
  }

  function readRow(row) {
    const name = row.querySelector('.divination-name')?.textContent.trim();
    const count = row.querySelector('.divination-ready, .divination-count')?.textContent;
    const match = /^(\d+)\s*\/\s*(\d+)$/.exec(count?.trim() || '');
    if (!name || !match) return null;
    const owned = Number(match[1]);
    const stackSize = Number(match[2]);
    if (!Number.isSafeInteger(owned) || !Number.isSafeInteger(stackSize) || stackSize < 1) return null;
    return { name, stackSize, limit: Math.floor(owned / stackSize) };
  }

  function renderRun(run, suffix = '') {
    run.button.textContent = `${run.stopReason ? '停止中' : '停止'} ${run.successes}/${run.total}${suffix}`;
    run.button.disabled = Boolean(run.stopReason);
  }

  function stop(run, reason) {
    if (run.stopReason) return;
    run.stopReason = reason;
    run.wake?.();
    renderRun(run);
  }

  function canDispatch(run) {
    if (!run.stopReason && !isCurrent(run)) stop(run, '已离开命运卡页或切换标签页');
    return !run.stopReason;
  }

  async function worker(run, cardId) {
    while (canDispatch(run) && run.sent < run.total) {
      const requestId = crypto.randomUUID();
      // 每个已发出的请求都占用一组额度，失败或结果不明时也不复用。
      run.sent += 1;
      try {
        const result = await request(`${cardsUrl}/exchange`, run.character, { cardId, requestId });
        if (result.success) {
          run.successes += 1;
          renderRun(run);
        } else {
          run.failure ||= result.message || '兑换失败';
          stop(run, run.failure);
        }
      } catch (error) {
        run.unknown += 1;
        run.failure ||= error.message;
        stop(run, run.failure);
      }
    }
  }

  function deckStock(bar) {
    const count = bar.querySelector('.divination-deck strong')?.textContent.trim().replace(/[,，\s]/g, '');
    return /^\d+$/.test(count) ? Number(count) : 0;
  }

  function scanDecks(panel, busy) {
    const bar = panel.querySelector('.divination-bar');
    const native = bar?.querySelector(deckButtonSelector);
    if (!native) return;
    let button = bar.querySelector('button[data-fpoe-decks]');
    if (button && button === active?.button) return;
    if (deckStock(bar) <= deckBatchSize || active?.decks || busy || !/^开启\s*100\s*张$/.test(native.textContent.trim())) {
      button?.remove();
      return;
    }
    if (!button) {
      button = document.createElement('button');
      button.type = 'button';
      button.dataset.fpoeDecks = 'all';
      button.className = `ant-btn ant-btn-default ant-btn-sm ${buttonClass}`;
      button.addEventListener('click', () => void start(button));
    }
    if (native.nextElementSibling !== button) native.after(button);
    if (button.textContent !== '全部开启') button.textContent = '全部开启';
    const disabled = Boolean(active || native.disabled);
    if (button.disabled !== disabled) button.disabled = disabled;
  }

  // 只有明确的 429 才重试。每一批的请求体（包括 requestId）保持不变。
  async function deckRequest(run, body) {
    const path = body ? cardsUrl + '/stacked-decks/open' : cardsUrl;
    for (let retry = 0; canDispatch(run); retry++) {
      try {
        return await request(path, run.character, body);
      } catch (error) {
        if (!(error instanceof RateLimitError)) {
          if (body) run.unknown = body.count;
          throw error;
        }
        if (retry >= 5) throw new Error('连续限流（429），已达到重试上限');
        const until = Date.now() + (error.wait > 0 ? error.wait : 3000 * 2 ** retry);
        while (canDispatch(run) && Date.now() < until) {
          const left = until - Date.now();
          renderRun(run, ` · 429 等待 ${Math.ceil(left / 1000)} 秒`);
          await new Promise(resolve => {
            const timer = setTimeout(resolve, Math.min(1000, left));
            run.wake = () => { clearTimeout(timer); resolve(); };
          });
          run.wake = null;
        }
        renderRun(run);
      }
    }
  }

  async function openDecks(run) {
    const stock = await deckRequest(run);
    if (!canDispatch(run)) return;
    if (!stock.success) throw new Error(stock.message || '读取未知的命运卡库存失败');
    let remaining = stock.data?.stackedDecks;
    if (!Number.isSafeInteger(remaining) || remaining <= 0) {
      refreshCharacter = run.character;
      throw new Error('最新库存不足或数量异常，请核对后再试');
    }
    // 用开始时核实的库存固定本次总数，途中新增的卡留到下次。
    run.total = remaining;
    renderRun(run);
    while (run.successes < run.total && canDispatch(run)) {
      if (!Number.isSafeInteger(remaining) || remaining < run.total - run.successes) {
        refreshCharacter = run.character;
        throw new Error('最新库存不足或数量异常，请核对后再试');
      }
      const count = Math.min(deckBatchSize, run.total - run.successes);
      run.sent += count;
      const result = await deckRequest(run, { count, requestId: crypto.randomUUID() });
      if (!result) return;
      if (!result.success) throw new Error(result.message || '开启失败');
      run.successes += count;
      remaining = result.data?.view?.stackedDecks;
      renderRun(run);
    }
  }

  async function redeem(run, visibleCard) {
    const result = await request(cardsUrl, run.character);
    if (!canDispatch(run)) return;
    if (!result.success) throw new Error(result.message || '读取命运卡库存失败');
    if (!Array.isArray(result.data?.cards)) throw new Error('命运卡库存格式异常');
    const matches = result.data.cards.filter(card => card.name === visibleCard.name);
    const card = matches[0];
    if (matches.length !== 1 || typeof card.id !== 'string' || card.stackSize !== visibleCard.stackSize
      || !Number.isSafeInteger(card.owned) || card.owned < 0) {
      throw new Error('卡片资料已变化，请刷新后再试');
    }
    run.total = Math.min(visibleCard.limit, Math.floor(card.owned / card.stackSize));
    if (!card.exchangeable || run.total < 2) {
      refreshCharacter = run.character;
      throw new Error('最新库存不足两组或卡片已不可兑换');
    }
    renderRun(run);
    await Promise.all(Array.from({ length: Math.min(concurrency, run.total) }, () => worker(run, card.id)));
  }

  function start(button) {
    if (active) return startCards(button);
    return packTasks.run('cards', {
      title: button.dataset.fpoeDecks ? '开启未知的命运卡' : '命运卡兑换', nodes: [button], anchor: button,
      cancel: () => { if (active) stop(active, '手动停止'); }
    }, () => startCards(button));
  }

  async function startCards(button) {
    if (active) {
      if (active.button === button) stop(active, '手动停止');
      return;
    }
    const decks = button.dataset.fpoeDecks === 'all';
    const row = button.closest(decks ? '.divination-bar' : rowSelector);
    const panel = row?.closest('.divination');
    const card = !decks && row && readRow(row);
    const character = characterId();
    if (!isVisible(panel) || document.hidden || (refreshCharacter && refreshCharacter === character)
      || panel.getAttribute('aria-busy') === 'true') return;
    if (decks) {
      if (deckStock(row) <= deckBatchSize || row.querySelector(deckButtonSelector)?.disabled !== false) return;
    } else if (rowActions(row).exchange?.disabled !== false || !card || card.limit < 2) return;
    if (!character || !navigator.locks || !crypto.randomUUID) {
      showNotice('批量操作需要有效的角色登录和支持 Web Locks 的浏览器');
      return;
    }

    const run = {
      button, row, panel, character, decks, url: location.href, total: decks ? deckStock(row) : card.limit,
      sent: 0, successes: 0, unknown: 0, stopReason: '', failure: '',
    };
    active = run;
    renderRun(run);
    queueScan();
    try {
      // 覆盖库存读取和所有在途请求，同角色跨标签页互斥。
      await navigator.locks.request(`fpoe-card-batch:${character}`, { ifAvailable: true }, async lock => {
        if (!canDispatch(run)) return;
        if (!lock) throw new Error('该角色的上一批命运卡操作仍在进行');
        if (decks) await openDecks(run);
        else await redeem(run, card);
      });
    } catch (error) {
      run.failure = error.message;
      stop(run, run.failure);
    } finally {
      active = null;
      run.button.disabled = true;
      if (run.sent) refreshCharacter = run.character;
      const label = decks ? '未知的命运卡：已确认开启' : card.name + '：已确认兑换';
      const unit = decks ? '张' : '组';
      showNotice(`${label} ${run.successes}/${run.total} ${unit}`
        + (run.stopReason ? `，${run.stopReason}` : '')
        + (run.failure && run.failure !== run.stopReason ? `，${run.failure}` : '')
        + (run.unknown ? `，${run.unknown} ${unit}结果待确认，请核对库存` : ''));
      queueScan();
    }
  }

  function scan() {
    scanQueued = false;
    const panels = Array.from(document.querySelectorAll('.divination'));
    currentPanel = panels.find(isVisible) || panels[0] || null;
    if (!isVisible(currentPanel) || document.hidden) return;
    const refresh = currentPanel.querySelector('button.divination-refresh');
    const busy = currentPanel.getAttribute('aria-busy') === 'true';
    if (!active && refreshCharacter && refreshCharacter === characterId() && !busy && refresh && !refresh.disabled) {
      refreshCharacter = null;
      refresh.click();
      return;
    }
    scanDecks(currentPanel, busy);
    for (const row of currentPanel.querySelectorAll(rowSelector)) {
      const { exchange, anchor } = rowActions(row);
      let button = row.querySelector(`.${buttonClass}`);
      if (active && button === active.button) continue;
      if (!exchange || (readRow(row)?.limit ?? 0) < 2) {
        button?.remove();
        continue;
      }
      if (!button) {
        button = document.createElement('button');
        button.type = 'button';
        button.className = `ant-btn ant-btn-default ant-btn-sm ${buttonClass}`;
        button.addEventListener('click', () => void start(button));
      }
      if (button.nextElementSibling !== anchor) anchor.before(button);
      if (button.textContent !== '连续兑换') button.textContent = '连续兑换';
      const disabled = Boolean(active || busy || exchange.disabled);
      if (button.disabled !== disabled) button.disabled = disabled;
    }
  }

  function queueScan() {
    if (scanQueued) return;
    scanQueued = true;
    requestAnimationFrame(scan);
  }

  document.addEventListener('click', event => {
    if (!active || !(event.target instanceof Element)) return;
    const nativeAction = event.target.closest(`${oldExchangeSelector}, ${actionGroupSelector} > button, .divination-bar > button`);
    if (nativeAction && !nativeAction.classList.contains(buttonClass)
      && nativeAction.closest('.divination') === active.panel) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);

  document.addEventListener('visibilitychange', () => {
    if (active && document.hidden) stop(active, '已切换浏览器标签页');
    queueScan();
  });
  window.addEventListener('pagehide', () => {
    if (active) stop(active, '已离开当前页面');
  });
  window.addEventListener('pageshow', queueScan);
  window.addEventListener('storage', () => {
    if (active) canDispatch(active);
  });

  const observer = new MutationObserver(records => {
    // 长批次的进度文本每 100 张更新一次，无需因此重扫整张卡片列表。
    if (active?.decks && records.every(({ target }) => target === active.button)) return;
    const panelChanged = currentPanel && (!currentPanel.isConnected || records.some(({ target }) =>
      currentPanel.contains(target) || target.contains(currentPanel)));
    const panelAdded = !panelChanged && records.some(({ addedNodes }) => Array.from(addedNodes).some(node =>
      node instanceof Element && (node.matches('.divination') || node.querySelector('.divination'))));
    if (!panelChanged && !panelAdded) return;
    if (active) canDispatch(active);
    queueScan();
  });
  observer.observe(document.body, {
    childList: true, subtree: true, characterData: true, attributes: true,
    attributeFilter: ['class', 'style', 'hidden', 'aria-hidden', 'aria-busy', 'disabled'],
  });
  queueScan();
})();
} catch (error) {
  console.error('[玩法整合包] FPOE 命运卡连续兑换 初始化失败', error);
}

// 项链涂油效果.user.js · 1.6.6
try {
(() => {
  'use strict';

  const CACHE_KEY = 'idlepoeAnointEffect.passiveTreeV6';
  const CARD_CLASS = 'idlepoe-anoint-effect-card';
  const EQUIPMENT_EFFECT_CLASS = 'idlepoe-anoint-equipment-effect';
  const OIL_RECIPE_CLASS = 'idlepoe-anoint-oil-recipe';
  const OIL_LABEL_CLASS = 'idlepoe-anoint-oil-label';
  const ALT_HIDDEN_CLASS = 'idlepoe-anoint-alt-held';
  const STYLE_ID = 'idlepoe-anoint-effect-style';
  const ANOINT_NAME_PATTERN = /配置\s*[【[]\s*([^】\]]+?)\s*[】\]]/;
  const ANOINT_MAGIC_ID = 7502;
  const RING_ANOINT_MAGIC_ID = 7503;
  const MYCELIUM_ANOINT_MAGIC_ID = 11801;
  const MYCELIUM_BASE_ID = 'jewel_mycelium_core';
  const NECKLACE_EQUIPMENT_TYPE = 281474976710656;
  const RING_EQUIPMENT_TYPE = 562949953421312;
  const HELMET_EQUIPMENT_MASK = 0xfc00000000n;
  const OIL_LABELS = {
    ClearOil: '清澈圣油',
    SepiaOil: '墨色圣油',
    AmberOil: '琥珀圣油',
    VerdantOil: '翠绿圣油',
    TealOil: '水蓝圣油',
    AzureOil: '天蓝圣油',
    IndigoOil: '靛青圣油',
    VioletOil: '紫色圣油',
    CrimsonOil: '绯红圣油',
    BlackOil: '漆黑圣油',
    OpalescentOil: '乳白圣油',
    SilverOil: '白银圣油',
    GoldenOil: '金色圣油',
    PrismaticOil: '虹彩圣油',
  };
  const RING_ANOINT_RECIPES = [
    ['ClearOil', 'ClearOil'], ['ClearOil', 'SepiaOil'], ['SepiaOil', 'SepiaOil'], ['ClearOil', 'AmberOil'],
    ['SepiaOil', 'AmberOil'], ['ClearOil', 'VerdantOil'], ['SepiaOil', 'VerdantOil'], ['AmberOil', 'AmberOil'],
    ['ClearOil', 'TealOil'], ['AmberOil', 'VerdantOil'], ['SepiaOil', 'TealOil'], ['VerdantOil', 'VerdantOil'],
    ['AmberOil', 'TealOil'], ['ClearOil', 'AzureOil'], ['VerdantOil', 'TealOil'], ['SepiaOil', 'AzureOil'],
    ['AmberOil', 'AzureOil'], ['TealOil', 'TealOil'], ['VerdantOil', 'AzureOil'], ['ClearOil', 'VioletOil'],
    ['TealOil', 'AzureOil'], ['SepiaOil', 'VioletOil'], ['AmberOil', 'VioletOil'], ['VerdantOil', 'VioletOil'],
    ['AzureOil', 'AzureOil'], ['TealOil', 'VioletOil'], ['AzureOil', 'VioletOil'], ['ClearOil', 'CrimsonOil'],
    ['SepiaOil', 'CrimsonOil'], ['AmberOil', 'CrimsonOil'], ['VioletOil', 'VioletOil'], ['VerdantOil', 'CrimsonOil'],
    ['TealOil', 'CrimsonOil'], ['AzureOil', 'CrimsonOil'], ['VioletOil', 'CrimsonOil'], ['CrimsonOil', 'CrimsonOil'],
    ['ClearOil', 'BlackOil'], ['SepiaOil', 'BlackOil'], ['AmberOil', 'BlackOil'], ['VerdantOil', 'BlackOil'],
    ['TealOil', 'BlackOil'], ['AzureOil', 'BlackOil'], ['VioletOil', 'BlackOil'], ['CrimsonOil', 'BlackOil'],
    ['ClearOil', 'OpalescentOil'], ['SepiaOil', 'OpalescentOil'], ['AmberOil', 'OpalescentOil'], ['VerdantOil', 'OpalescentOil'],
    ['TealOil', 'OpalescentOil'], ['AzureOil', 'OpalescentOil'], ['VioletOil', 'OpalescentOil'], ['CrimsonOil', 'OpalescentOil'],
    ['BlackOil', 'BlackOil'], ['ClearOil', 'SilverOil'], ['SepiaOil', 'SilverOil'], ['AmberOil', 'SilverOil'],
    ['VerdantOil', 'SilverOil'], ['TealOil', 'SilverOil'], ['AzureOil', 'SilverOil'], ['BlackOil', 'OpalescentOil'],
    ['VioletOil', 'SilverOil'], ['CrimsonOil', 'SilverOil'], ['OpalescentOil', 'OpalescentOil'], ['ClearOil', 'GoldenOil'],
    ['SepiaOil', 'GoldenOil'], ['AmberOil', 'GoldenOil'], ['VerdantOil', 'GoldenOil'], ['TealOil', 'GoldenOil'],
    ['AzureOil', 'GoldenOil'], ['BlackOil', 'SilverOil'], ['VioletOil', 'GoldenOil'], ['CrimsonOil', 'GoldenOil'],
    ['OpalescentOil', 'SilverOil'], ['BlackOil', 'GoldenOil'], ['SilverOil', 'SilverOil'], ['OpalescentOil', 'GoldenOil'],
    ['SilverOil', 'GoldenOil'], ['GoldenOil', 'GoldenOil'], ['ClearOil', 'IndigoOil'], ['SepiaOil', 'IndigoOil'],
    ['AmberOil', 'IndigoOil'], ['VerdantOil', 'IndigoOil'], ['TealOil', 'IndigoOil'], ['AzureOil', 'IndigoOil'],
    ['IndigoOil', 'IndigoOil'], ['IndigoOil', 'VioletOil'], ['IndigoOil', 'CrimsonOil'], ['IndigoOil', 'BlackOil'],
    ['IndigoOil', 'OpalescentOil'], ['IndigoOil', 'SilverOil'], ['IndigoOil', 'GoldenOil'],
  ];
  const BUILTIN_HIDDEN_ANOINTS = [
    {
      name: '狂躁脊针',
      recipe: ['PrismaticOil', 'BlackOil', 'SilverOil'],
      displayStats: ['任意生命药剂生效期间，击中缓速藤蔓少于 8 层的敌人时施加一层缓速藤蔓'],
      reminderText: ['最多有 10 根蔓藤可以抓住你，每根蔓藤都使你移动速度降低 8%。移动可以挣脱'],
    },
    {
      name: '西奥妮的野心',
      recipe: ['PrismaticOil', 'AzureOil', 'BlackOil'],
      displayStats: ['能设定额外目标的打击技能可以将设定额外目标的范围扩大 40%'],
      reminderText: [],
    },
    {
      name: '砖石与法术',
      recipe: ['PrismaticOil', 'IndigoOil', 'SilverOil'],
      displayStats: ['每召唤一个图腾，你受到的秘术增强效果提高 10%'],
      reminderText: ['秘术增强可以使施法速度提高 20%，魔力恢复速度提高 30%'],
    },
    {
      name: '信仰壁垒',
      recipe: ['PrismaticOil', 'CrimsonOil', 'CrimsonOil'],
      displayStats: ['你创造的奉献地面还会使你受到的伤害性异常状态的持续时间缩短 50%'],
      reminderText: ['友军在你产生的奉献地面上按照生命上限百分比每秒再生生命，并且他们身上的诅咒效果降低 50%', '伤害类异常状态包括流血、点燃和中毒'],
    },
    {
      name: '黑暗之力',
      recipe: ['PrismaticOil', 'OpalescentOil', 'OpalescentOil'],
      displayStats: ['伤害穿透 15% 混沌抗性'],
      reminderText: [],
    },
    {
      name: '持久风暴',
      recipe: ['PrismaticOil', 'VioletOil', 'OpalescentOil'],
      displayStats: ['敌人受到的元素异常状态时间延长 50%'],
      reminderText: ['被点燃、烧灼、冰缓、冰冻、脆弱、感电和精疲力尽统称为元素异常状态'],
    },
    {
      name: '学识壁垒',
      recipe: ['PrismaticOil', 'OpalescentOil', 'SilverOil'],
      displayStats: ['你每配置一种不同的专精，能量护盾充能率提高 6%'],
      reminderText: [],
    },
    {
      name: '混合弹药',
      recipe: ['PrismaticOil', 'CrimsonOil', 'OpalescentOil'],
      displayStats: ['近期每引爆一个地雷，投掷陷阱的冷却回复速度提高 5%'],
      reminderText: ['近期内意指 4 秒内'],
    },
    {
      name: '无影无形',
      recipe: ['PrismaticOil', 'SilverOil', 'SilverOil'],
      displayStats: ['你身上的灵巧效果降低的速度减慢 50%', '灵巧效果降低到 20% 时从你身上移除'],
      reminderText: ['灵巧最初有 15% 的几率避免所有攻击击中，并使移动速度提高 30%，该增益随时间流逝递减，降低到 0% 时移除。在已经获得灵巧的情况下，无法再次获得灵巧'],
    },
    {
      name: '崇拜菌潮之心',
      recipe: ['PrismaticOil', 'PrismaticOil', 'PrismaticOil'],
      displayStats: ['产生真菌地表，而非奉献地面'],
      reminderText: ['友军在你产生的奉献地面上按照生命上限百分比每秒再生生命，并且他们身上的诅咒效果降低 50%', '在你真菌地表上的队友获得 +25% 混沌抗性。在你真菌地表上的敌人所有抗性 -10%'],
    },
    {
      name: '荒野传承',
      recipe: ['PrismaticOil', 'CrimsonOil', 'BlackOil'],
      displayStats: ['叠加至少 10 层魔力燃烧时，酊剂的效果提高 40%'],
      reminderText: [],
    },
    {
      name: '定向精准',
      recipe: ['PrismaticOil', 'CrimsonOil', 'GoldenOil'],
      displayStats: ['弹幕的首次与最终射击发射的投射物会归返'],
      reminderText: [],
    },
    {
      name: '百战伤疤',
      recipe: ['PrismaticOil', 'AzureOil', 'CrimsonOil'],
      displayStats: ['药剂给予的生命恢复提高 15%', '受到的持续伤害在任意生命药剂生效期间总降 25%'],
      reminderText: [],
    },
    {
      name: '怒意难平',
      recipe: ['PrismaticOil', 'AzureOil', 'SilverOil'],
      displayStats: ['怒火下限 +8'],
      reminderText: ['每点怒火使攻击伤害总增 1%。怒火上限为 30 点。若过去 2 秒内没有被击中或获得怒火，则每秒失去 10 点怒火'],
    },
    {
      name: '战士之道',
      recipe: ['PrismaticOil', 'BlackOil', 'OpalescentOil'],
      displayStats: ['近战伤害提高 16%', '该装备的护甲提高 16%', '+16 最大生命', '+30 力量'],
      reminderText: [],
    },
    {
      name: '希望道标',
      recipe: ['PrismaticOil', 'VioletOil', 'CrimsonOil'],
      displayStats: ['光环技能范围提高 80%'],
      reminderText: [],
    },
    {
      name: '罪无可恕',
      recipe: ['PrismaticOil', 'BlackOil', 'GoldenOil'],
      displayStats: ['使用的反击技能有 20% 的几率仍可使用，并且不消耗冷却使用次数'],
      reminderText: ['维持可用状态时，技能不会进入冷却'],
    },
    {
      name: '刻意凌虐',
      recipe: ['PrismaticOil', 'VioletOil', 'SilverOil'],
      displayStats: ['你造成的穿刺效果在持续时间消减 1 秒后提高 50%'],
      reminderText: ['当一个被穿刺的敌人被击中，穿刺效果会对该敌人造成该穿刺击中物理伤害的 10%。穿刺效果持续 5 次击中，或持续 8 秒'],
    },
    {
      name: '锲而不舍',
      recipe: ['PrismaticOil', 'IndigoOil', 'CrimsonOil'],
      displayStats: ['被击中时承受 -10 物理伤害', '每等级被击中时，承受 -1 物理伤害'],
      reminderText: [],
    },
    {
      name: '圣战',
      recipe: ['PrismaticOil', 'OpalescentOil', 'GoldenOil'],
      displayStats: ['魔力上限提高 8%', '心灵幻化'],
      reminderText: ['对魔力上限的增幅与减益有 30% 也套用于伤害'],
    },
    {
      name: '宁静',
      recipe: ['PrismaticOil', 'SilverOil', 'GoldenOil'],
      displayStats: ['能量护盾上限提高 5%', '灵魂幻化'],
      reminderText: ['对能量护盾上限的增幅与减益有 30% 也套用于法术伤害'],
    },
    {
      name: '净化的思想',
      recipe: ['PrismaticOil', 'AzureOil', 'GoldenOil'],
      displayStats: ['混沌抗性翻倍'],
      reminderText: [],
    },
    {
      name: '岩石之势',
      recipe: ['PrismaticOil', 'VioletOil', 'GoldenOil'],
      displayStats: ['被击中时有 20% 的几率避免物理伤害'],
      reminderText: ['躲避伤害的几率不能高于 75%'],
    },
    {
      name: '顽强',
      recipe: ['PrismaticOil', 'GoldenOil', 'GoldenOil'],
      displayStats: ['生命上限提高 5%', '身体幻化'],
      reminderText: ['对生命上限的增幅与减益有 30% 也套用于攻击伤害'],
    },
  ];

  let passiveNodeMapPromise = null;
  let renderSerial = 0;
  let equipmentRenderSerial = 0;
  const dismissedEquipment = new WeakSet();
  let effectLivenessFrame = 0;

  const getIndexScriptUrl = () => [...document.scripts]
    .map((script) => script.src)
    .find((src) => /\/assets\/index-[\w-]+\.js(?:\?|$)/.test(src)) || '';

  const fetchText = async (url) => {
    const response = await window.fetch(url, { credentials: 'same-origin' });
    if (!response.ok) throw new Error(`资源读取失败（HTTP ${response.status}）`);
    return response.text();
  };

  const discoverPassiveTreeUrl = async () => {
    let indexUrl = getIndexScriptUrl();
    if (!indexUrl) {
      const html = await fetchText(window.location.origin);
      const indexMatch = html.match(/(?:src|href)=["']([^"']*\/assets\/index-[\w-]+\.js)["']/);
      if (indexMatch) indexUrl = new URL(indexMatch[1], window.location.origin).href;
    }
    if (!indexUrl) throw new Error('未找到当前页面入口资源');
    const indexSource = await fetchText(indexUrl);
    const skillChunkMatch = indexSource.match(/assets\/skill-tree-[\w-]+\.js/);
    if (!skillChunkMatch) throw new Error('未找到当前天赋树资源');
    const queue = [new URL(skillChunkMatch[0], window.location.origin).href];
    const seen = new Set(queue);
    // 新版将数据地址抽到共享模块，沿同源依赖查找，不执行模块代码。
    for (let cursor = 0; cursor < queue.length && cursor < 40; cursor++) {
      const moduleUrl = queue[cursor];
      const source = await fetchText(moduleUrl);
      const treeMatch = source.match(/["'`]([^"'`]*skillTree\.client-[\w-]+\.json)["'`]/);
      if (treeMatch) {
        const ref = treeMatch[1];
        const url = new URL(ref, ref.startsWith('assets/') ? `${window.location.origin}/` : moduleUrl);
        if (url.origin === window.location.origin && url.pathname.startsWith('/assets/')) return url.href;
      }
      const dependencies = [...source.matchAll(/["'`]([^"'`\s]+\.js(?:\?[^"'`\s]*)?)["'`]/g)]
        .map((match) => match[1])
        .sort((a, b) => Number(/loadTree|SkillTree/.test(b)) - Number(/loadTree|SkillTree/.test(a)));
      for (const ref of dependencies) {
        const url = new URL(ref, ref.startsWith('assets/') ? `${window.location.origin}/` : moduleUrl);
        if (url.origin !== window.location.origin || !url.pathname.startsWith('/assets/') || seen.has(url.href)) continue;
        seen.add(url.href);
        queue.push(url.href);
      }
    }
    throw new Error('未找到当前天赋数据');
  };

  const readCachedNodeMaps = (treeUrl) => {
    try {
      const cached = JSON.parse(window.localStorage.getItem(CACHE_KEY) || 'null');
      if (cached?.treeUrl !== treeUrl || !cached?.maps?.byId || !cached?.maps?.byName || !cached?.maps?.byRecipe) return null;
      return cached.maps;
    } catch {
      return null;
    }
  };

  const writeCachedNodeMaps = (treeUrl, maps) => {
    try {
      window.localStorage.setItem(CACHE_KEY, JSON.stringify({ treeUrl, maps }));
    } catch {
      // 缓存失败不影响本次显示。
    }
  };

  const toRecipeKey = (recipe) => Array.isArray(recipe)
    ? recipe.map((oil) => String(oil || '').replace(/[^A-Za-z0-9]/g, '')).filter(Boolean).sort().join('|')
    : '';

  const buildAnointNodeMaps = (treeData) => {
    const byId = {};
    const byName = {};
    const byRecipe = {};
    for (const [nodeId, node] of Object.entries(treeData?.nodes || {})) {
      if (!Array.isArray(node?.recipe) || node.recipe.length !== 3) continue;
      const name = String(node?.name || '').trim();
      if (!name) continue;
      const displayStats = Array.isArray(node?.displayStats)
        ? node.displayStats.map((line) => String(line || '').trim()).filter(Boolean)
        : [];
      const reminderText = Array.isArray(node?.reminderText)
        ? node.reminderText.map((line) => String(line || '').trim()).filter(Boolean)
        : [];
      const recipe = node.recipe.map((oil) => String(oil || ''));
      const normalizedNode = { nodeId, name, recipe, displayStats, reminderText };
      byId[String(nodeId)] = normalizedNode;
      (byName[name] ||= []).push(normalizedNode);
      const recipeKey = toRecipeKey(recipe);
      if (recipeKey) byRecipe[recipeKey] = normalizedNode;
    }
    for (const [index, builtin] of BUILTIN_HIDDEN_ANOINTS.entries()) {
      if (byName[builtin.name]?.length) continue;
      const normalizedNode = {
        nodeId: `hidden-${index + 1}`,
        name: builtin.name,
        recipe: [...builtin.recipe],
        displayStats: [...builtin.displayStats],
        reminderText: [...builtin.reminderText],
        builtin: true,
      };
      byId[String(normalizedNode.nodeId)] = normalizedNode;
      byName[normalizedNode.name] = [normalizedNode];
      const recipeKey = toRecipeKey(normalizedNode.recipe);
      if (recipeKey && !byRecipe[recipeKey]) byRecipe[recipeKey] = normalizedNode;
    }
    return { byId, byName, byRecipe };
  };

  const loadPassiveNodeMap = async () => {
    if (passiveNodeMapPromise) return passiveNodeMapPromise;
    passiveNodeMapPromise = (async () => {
      const treeUrl = await discoverPassiveTreeUrl();
      const cachedMaps = readCachedNodeMaps(treeUrl);
      if (cachedMaps) return cachedMaps;
      const response = await window.fetch(treeUrl, { credentials: 'same-origin' });
      if (!response.ok) throw new Error(`天赋数据读取失败（HTTP ${response.status}）`);
      const maps = buildAnointNodeMaps(await response.json());
      if (!Object.keys(maps.byRecipe).length) throw new Error('当前天赋数据中没有可涂油天赋');
      writeCachedNodeMaps(treeUrl, maps);
      return maps;
    })().catch((error) => {
      passiveNodeMapPromise = null;
      throw error;
    });
    return passiveNodeMapPromise;
  };

  const installStyle = () => {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      .${CARD_CLASS}{margin-top:8px;margin-left:-8px;padding:10px 12px;border:1px solid #6b5a3d;border-radius:6px;background:rgba(19,22,28,.82);color:#d7dbe5;line-height:1.55;white-space:normal}
      .${CARD_CLASS}__name{color:#d7b56d;font-weight:700;margin-bottom:4px}
      .${CARD_CLASS}__line{display:block;color:#d7dbe5}
      .${CARD_CLASS}__reminder{display:block;margin-top:5px;color:#9ca3af;font-size:12px}
      .${CARD_CLASS}__status{color:#9ca3af}
      .${OIL_LABEL_CLASS}{display:inline-block;margin-left:.6em;font-size:.9em;font-weight:400;white-space:nowrap}
      .${OIL_RECIPE_CLASS}{display:inline-flex!important;align-items:center!important;flex-wrap:nowrap!important;gap:.1em;margin-left:.35em;font-size:inherit!important;line-height:1!important;vertical-align:-.12em!important}
      .${OIL_RECIPE_CLASS} img{display:block!important;box-sizing:border-box!important;flex:0 0 1em!important;width:1em!important;min-width:1em!important;max-width:1em!important;height:1em!important;min-height:1em!important;max-height:1em!important;margin:0!important;object-fit:contain!important;filter:drop-shadow(0 1px 1px rgba(0,0,0,.8))}
      .${EQUIPMENT_EFFECT_CLASS}{position:fixed;z-index:2147483646;box-sizing:border-box;width:252px;max-width:calc(100vw - 16px);padding:10px 11px;border:1px solid rgba(210,180,105,.72);border-radius:2px;background:rgba(13,13,13,.94);box-shadow:0 3px 13px rgba(0,0,0,.58);color:#f2f2f2;line-height:1.4;white-space:normal;pointer-events:none}
      .${EQUIPMENT_EFFECT_CLASS}__name{margin-bottom:6px;color:#fff;font-size:13px;font-weight:700}
      .${EQUIPMENT_EFFECT_CLASS}__section+ .${EQUIPMENT_EFFECT_CLASS}__section{margin-top:8px;padding-top:7px;border-top:1px solid rgba(210,180,105,.35)}
      .${EQUIPMENT_EFFECT_CLASS}__line{display:block;color:#f2f2f2;font-size:11px}
      .${EQUIPMENT_EFFECT_CLASS}__reminder{display:block;margin-top:6px;color:#b9b9b9;font-size:10px}
      html.${ALT_HIDDEN_CLASS} .${EQUIPMENT_EFFECT_CLASS}{display:none!important}
      body.light .${CARD_CLASS}{background:#fff;color:#111;border-color:#b8b8b8;box-shadow:0 2px 8px rgba(0,0,0,.12)}
      body.light .${CARD_CLASS}__name,body.light .${CARD_CLASS}__line{color:#111}
      body.light .${CARD_CLASS}__reminder,body.light .${CARD_CLASS}__status{color:#555}
      body.light .${EQUIPMENT_EFFECT_CLASS}{background:rgba(255,255,255,.98);color:#111;border-color:#b8b8b8;box-shadow:0 3px 13px rgba(0,0,0,.2)}
      body.light .${EQUIPMENT_EFFECT_CLASS}__name,body.light .${EQUIPMENT_EFFECT_CLASS}__line{color:#111}
      body.light .${EQUIPMENT_EFFECT_CLASS}__reminder{color:#555}
      body.light .${EQUIPMENT_EFFECT_CLASS}__section+ .${EQUIPMENT_EFFECT_CLASS}__section{border-top-color:#d7d7d7}
    `;
    (document.head || document.documentElement).append(style);
  };

  const removeCards = (except = null) => document.querySelectorAll(`.${CARD_CLASS}`)
    .forEach((card) => {
      if (card !== except) card.remove();
    });

  const isActuallyVisible = (element) => {
    if (!element?.isConnected || element.hidden || element.getAttribute?.('aria-hidden') === 'true') return false;
    try {
      if (typeof element.checkVisibility === 'function' && !element.checkVisibility({
        opacityProperty: true,
        visibilityProperty: true,
        contentVisibilityAuto: true,
      })) return false;
    } catch {
      // 旧版浏览器继续使用下面的祖先链后备检查。
    }
    for (let current = element; current; current = current.parentElement) {
      if (current.hidden || current.getAttribute?.('aria-hidden') === 'true' || current.inert) return false;
      const className = String(current.className || '');
      if (/(?:ant-(?:tooltip|popover|dropdown)-hidden|(?:tooltip|popover|dropdown)[^\s]*-hidden)/.test(className)) return false;
      const style = window.getComputedStyle?.(current);
      if (style?.display === 'none' || style?.visibility === 'hidden' || style?.visibility === 'collapse') return false;
      if (Number.parseFloat(style?.opacity || '1') <= 0.001) return false;
    }
    const rect = element.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  };

  const findVisibleRecipeContent = () => [...document.querySelectorAll('.craft-info-title')]
    .filter((element) => element.textContent?.trim() === '配方')
    .map((title) => title.closest('.craft-info-group')?.querySelector('.craft-info-content'))
    .find((content) => content && isActuallyVisible(content)) || null;

  const readAnointName = (content) => {
    if (!content) return '';
    const copy = content.cloneNode(true);
    copy.querySelectorAll(`.${CARD_CLASS}`).forEach((card) => card.remove());
    return String(copy.textContent || '').match(ANOINT_NAME_PATTERN)?.[1]?.trim() || '';
  };

  const readSelectedOilRecipeKey = () => {
    const oils = [...document.querySelectorAll('.anoint-oil-row')]
      .filter((row) => row.getClientRects().length > 0)
      .map((row) => row.querySelector('.ant-select-selection-item img'))
      .map((image) => {
        if (!image) return '';
        try {
          const filename = decodeURIComponent(new URL(image.currentSrc || image.src, window.location.origin).pathname.split('/').pop() || '');
          return filename.replace(/\s+inventory icon\.png$/i, '').replace(/[^A-Za-z0-9]/g, '');
        } catch {
          return '';
        }
      })
      .filter(Boolean);
    return oils.length === 3 ? toRecipeKey(oils) : '';
  };

  const findLeafEnchantmentLines = (equipmentElement) => [...equipmentElement.querySelectorAll('.enchantment-magics div')]
    .filter((element) => ![...element.children].some((child) => String(child.textContent || '').trim()));

  const findEquipmentAnointLines = (equipmentElement) => findLeafEnchantmentLines(equipmentElement)
    .filter((element) => ANOINT_NAME_PATTERN.test(String(element.textContent || '')));

  const readEquipmentData = (equipmentElement) => {
    let instance = equipmentElement?.__vueParentComponent;
    for (let depth = 0; instance && depth < 8; depth += 1, instance = instance.parent) {
      const equipment = instance.props?.equipment
        || instance.setupState?.equipment
        || instance.proxy?.equipment;
      if (equipment && typeof equipment === 'object') return equipment;
    }
    return null;
  };

  const readEquipmentAffixes = (equipmentElement) => {
    const equipment = readEquipmentData(equipmentElement);
    if (!equipment) return [];
    if (Array.isArray(equipment.affixes)) return equipment.affixes;
    if (Array.isArray(equipment.data?.affixes)) return equipment.data.affixes;
    return equipment.enchantmentMagics ? [{ name: '附魔', magics: equipment.enchantmentMagics }] : [];
  };

  const readEquipmentAnointNodeIds = (equipmentElement, magicId = ANOINT_MAGIC_ID) => {
    const affixValues = readEquipmentAffixes(equipmentElement).flatMap((affix) => {
      const values = affix?.magics?.[magicId];
      return Array.isArray(values) ? values : [];
    });
    const values = affixValues.length ? affixValues : readEquipmentData(equipmentElement)?.enchantmentMagics?.[magicId];
    return Array.isArray(values)
      ? values.map(Number).filter((nodeId) => Number.isInteger(nodeId) && nodeId > 0).map(String)
      : [];
  };

  const readMyceliumAnointNodes = (equipmentElement, maps) => {
    const nodeIds = readEquipmentAnointNodeIds(equipmentElement, MYCELIUM_ANOINT_MAGIC_ID);
    if (nodeIds.length) return nodeIds.map((nodeId) => maps.byId[nodeId]).filter(Boolean);
    return findLeafEnchantmentLines(equipmentElement).map((line) => {
      const text = String(line.textContent || '').trim();
      const name = text.match(/^其中\s*1\s*个增加的天赋为\s*[【[]?([^】\]]+)[】\]]?$/)?.[1]?.trim();
      if (!name) return null;
      const nodeId = name.match(/^(?:天赋节点\s*)?(\d+)$/)?.[1];
      if (nodeId) return maps.byId[nodeId];
      const sameNameNodes = maps.byName[name];
      return sameNameNodes?.length === 1 ? sameNameNodes[0] : null;
    }).filter(Boolean);
  };

  const ringAnointRecipeFromId = (recipeId) => {
    const id = Number(recipeId);
    return Number.isInteger(id) && RING_ANOINT_RECIPES[id - 1] ? [...RING_ANOINT_RECIPES[id - 1]] : [];
  };

  const readRingAnointNodes = (equipmentElement) => readEquipmentAffixes(equipmentElement).flatMap((affix, index) => {
    const values = affix?.magics?.[RING_ANOINT_MAGIC_ID];
    const recipeId = Array.isArray(values) ? Number(values[0]) : 0;
    const recipe = ringAnointRecipeFromId(recipeId);
    if (!recipe.length) return [];
    const effect = String(affix?.name || '').trim();
    return [{
      nodeId: `ring-${recipeId}-${index}`,
      name: '戒指涂油',
      recipe,
      displayStats: effect && effect !== '附魔' ? effect.split('\n').filter(Boolean) : [`菌潮塔涂油配方 ${recipeId}`],
      reminderText: [],
      lineTexts: effect && effect !== '附魔' ? effect.split('\n').filter(Boolean) : [`菌潮塔涂油配方 ${recipeId}`],
    }];
  });

  const isMyceliumEquipment = (equipmentElement) => {
    const equipment = readEquipmentData(equipmentElement);
    if (equipment?.baseId) return equipment.baseId === MYCELIUM_BASE_ID;
    return (equipment?.name || equipmentElement.querySelector?.('.title-name')?.textContent?.trim()) === '腐烂之种';
  };

  const isSupportedAnointEquipment = (equipmentElement) => {
    if (isMyceliumEquipment(equipmentElement)) return true;
    const equipmentType = readEquipmentData(equipmentElement)?.equipmentType;
    if (equipmentType != null) {
      try {
        const type = BigInt(equipmentType);
        return type === BigInt(NECKLACE_EQUIPMENT_TYPE)
          || type === BigInt(RING_EQUIPMENT_TYPE)
          || (type & HELMET_EQUIPMENT_MASK) !== 0n;
      } catch {
        return false;
      }
    }
    return [...equipmentElement.querySelectorAll('.stats > .property, .stats .property')]
      .some((element) => /项链|戒指|头盔/.test(String(element.textContent || '')));
  };

  const isEquipmentOperationModal = (modal) => {
    if (!modal) return false;
    const title = modal.querySelector?.('.ant-modal-title, [class*="modal-title"]');
    const titleText = String(title?.textContent || '').trim();
    const hasEquipment = Boolean(modal.querySelector?.('.equipment'));
    const hasCraftControls = Boolean(modal.querySelector?.('.anoint-oil-row, .craft-info-title, .ant-tabs, .ant-select'));
    return hasEquipment && (hasCraftControls || /改造|打造|涂油|工艺|附魔/.test(titleText));
  };

  const isVisibleModal = (modal) => isActuallyVisible(modal);

  const hasOpenEquipmentOperationModal = () => [...document.querySelectorAll('.ant-modal, [role="dialog"]')]
    .some((modal) => isEquipmentOperationModal(modal) && isVisibleModal(modal));

  const oilIconUrl = (oil) => {
    const words = String(oil || '').replace(/([a-z0-9])([A-Z])/g, '$1 $2');
    return new URL(`/currency-icons/${encodeURIComponent(`${words} inventory icon.png`)}`, window.location.origin).href;
  };

  const renderOilRecipe = (line, node) => {
    let recipe = line.querySelector(`:scope > .${OIL_RECIPE_CLASS}`);
    if (recipe?.dataset.nodeId === String(node.nodeId)) return recipe;
    recipe?.remove();
    recipe = document.createElement('span');
    recipe.className = OIL_RECIPE_CLASS;
    recipe.dataset.nodeId = String(node.nodeId);
    recipe.setAttribute('aria-label', `涂油配方：${node.recipe.map((oil) => OIL_LABELS[oil] || oil).join('、')}`);
    for (const oil of node.recipe) {
      const image = document.createElement('img');
      image.src = oilIconUrl(oil);
      image.alt = OIL_LABELS[oil] || oil;
      image.title = OIL_LABELS[oil] || oil;
      for (const [property, value] of Object.entries({
        width: '1em', minWidth: '1em', maxWidth: '1em',
        height: '1em', minHeight: '1em', maxHeight: '1em',
        margin: '0', objectFit: 'contain',
      })) image.style.setProperty(property.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`), value, 'important');
      recipe.append(image);
    }
    line.append(recipe);
    return recipe;
  };

  const appendOilRecipeLabel = (name, node) => {
    if (!node.recipe?.length) return;
    const label = document.createElement('span');
    label.className = OIL_LABEL_CLASS;
    label.title = '天赋涂油配方';
    label.textContent = node.recipe.map((oil) => (OIL_LABELS[oil] || oil).replace(/圣油$/, '')).join('+');
    name.append(label);
  };

  const fillEquipmentEffectCard = (card, nodes) => {
    card.replaceChildren();
    for (const node of nodes) {
      const section = document.createElement('section');
      section.className = `${EQUIPMENT_EFFECT_CLASS}__section`;
      const name = document.createElement('div');
      name.className = `${EQUIPMENT_EFFECT_CLASS}__name`;
      name.textContent = node.name;
      appendOilRecipeLabel(name, node);
      section.append(name);
      for (const text of node.displayStats || []) {
        const line = document.createElement('span');
        line.className = `${EQUIPMENT_EFFECT_CLASS}__line`;
        line.textContent = text;
        section.append(line);
      }
      if (node.reminderText?.length) {
        const reminder = document.createElement('span');
        reminder.className = `${EQUIPMENT_EFFECT_CLASS}__reminder`;
        reminder.textContent = node.reminderText.join('；');
        section.append(reminder);
      }
      card.append(section);
    }
  };

  const positionEquipmentEffectCard = (card, equipmentElement) => {
    const rect = equipmentElement.getBoundingClientRect();
    const width = Math.min(252, Math.max(168, window.innerWidth - 16));
    card.style.width = `${width}px`;
    let left = rect.right + 8;
    if (left + width > window.innerWidth - 8) left = Math.max(8, rect.left - width - 8);
    card.style.left = `${Math.round(left)}px`;
    const maxTop = Math.max(8, window.innerHeight - card.offsetHeight - 8);
    card.style.top = `${Math.round(Math.min(Math.max(8, rect.top), maxTop))}px`;
  };

  const renderEquipmentEffectCard = (equipmentElement, nodes) => {
    let card = [...document.querySelectorAll(`.${EQUIPMENT_EFFECT_CLASS}`)]
      .find((element) => element.__idlepoeOwner === equipmentElement);
    if (!card) {
      card = document.createElement('aside');
      card.className = EQUIPMENT_EFFECT_CLASS;
      card.__idlepoeOwner = equipmentElement;
      document.body.append(card);
    }
    const renderKey = nodes.map((node) => `${node.nodeId}:${node.name}`).join('|');
    if (card.dataset.renderKey !== renderKey) {
      card.dataset.renderKey = renderKey;
      fillEquipmentEffectCard(card, nodes);
    }
    positionEquipmentEffectCard(card, equipmentElement);
    startEffectLivenessMonitor();
    return card;
  };

  const pruneInactiveEffectCards = () => {
    const suppressAll = hasOpenEquipmentOperationModal();
    document.querySelectorAll(`.${EQUIPMENT_EFFECT_CLASS}`).forEach((card) => {
      const owner = card.__idlepoeOwner;
      if (suppressAll || dismissedEquipment.has(owner) || !isActuallyVisible(owner)) card.remove();
    });
  };

  function startEffectLivenessMonitor() {
    if (effectLivenessFrame) return;
    const monitor = () => {
      effectLivenessFrame = 0;
      pruneInactiveEffectCards();
      if (document.querySelector(`.${EQUIPMENT_EFFECT_CLASS}`)) {
        effectLivenessFrame = window.requestAnimationFrame(monitor);
      }
    };
    effectLivenessFrame = window.requestAnimationFrame(monitor);
  }

  const removeStaleEquipmentDecorations = (activeEquipment, activeRecipes = new Set()) => {
    document.querySelectorAll(`.${EQUIPMENT_EFFECT_CLASS}`).forEach((card) => {
      if (!activeEquipment.has(card.__idlepoeOwner)) card.remove();
    });
    document.querySelectorAll(`.${OIL_RECIPE_CLASS}`).forEach((recipe) => {
      if (!activeRecipes.has(recipe)) recipe.remove();
    });
  };

  const resolveEquipmentAnoints = ({ equipmentElement, isMycelium, lines, ringNodes }, maps, activeRecipes) => {
    if (isMycelium) return readMyceliumAnointNodes(equipmentElement, maps);
    const unusedNodeIds = readEquipmentAnointNodeIds(equipmentElement);
    const resolved = [];
    for (const line of lines) {
      const anointName = readAnointName(line);
      const matchingIndex = unusedNodeIds.findIndex((nodeId) => maps.byId[nodeId]?.name === anointName);
      const nodeId = matchingIndex >= 0 ? unusedNodeIds.splice(matchingIndex, 1)[0] : '';
      const sameNameNodes = maps.byName[anointName] || [];
      const node = maps.byId[nodeId] || (sameNameNodes.length === 1 ? sameNameNodes[0] : null);
      if (!node) continue;
      const recipe = renderOilRecipe(line, node);
      if (recipe) activeRecipes.add(recipe);
      resolved.push(node);
    }
    const leafLines = findLeafEnchantmentLines(equipmentElement);
    const claimedRingLines = new Set();
    for (const node of ringNodes) {
      const line = leafLines.find((candidate) => !claimedRingLines.has(candidate)
        && node.lineTexts.includes(String(candidate.textContent || '').trim()));
      if (!line) continue;
      claimedRingLines.add(line);
      const recipe = renderOilRecipe(line, node);
      if (recipe) activeRecipes.add(recipe);
      resolved.push(node);
    }
    return resolved;
  };

  const syncEquipmentAnoints = async () => {
    const currentSerial = ++equipmentRenderSerial;
    const candidates = [...document.querySelectorAll('.equipment')]
      .filter(isActuallyVisible)
      .filter(isSupportedAnointEquipment)
      .map((equipmentElement) => ({
        equipmentElement,
        isMycelium: isMyceliumEquipment(equipmentElement),
        lines: findEquipmentAnointLines(equipmentElement),
        ringNodes: readRingAnointNodes(equipmentElement),
      }))
      .filter(({ isMycelium, lines, ringNodes }) => isMycelium || lines.length || ringNodes.length);
    if (!candidates.length) {
      removeStaleEquipmentDecorations(new Set());
      return;
    }
    let maps;
    try {
      maps = await loadPassiveNodeMap();
    } catch {
      return;
    }
    if (currentSerial !== equipmentRenderSerial) return;
    const suppressEffectCards = hasOpenEquipmentOperationModal();
    const activeEquipment = new Set();
    const activeRecipes = new Set();
    for (const candidate of candidates) {
      const { equipmentElement } = candidate;
      const resolved = resolveEquipmentAnoints(candidate, maps, activeRecipes);
      if (!resolved.length) continue;
      if (!suppressEffectCards && !dismissedEquipment.has(equipmentElement)) {
        activeEquipment.add(equipmentElement);
        renderEquipmentEffectCard(equipmentElement, resolved);
      }
    }
    removeStaleEquipmentDecorations(activeEquipment, activeRecipes);
  };

  const createCard = (renderKey) => {
    const card = document.createElement('div');
    card.className = CARD_CLASS;
    card.dataset.renderKey = renderKey;
    return card;
  };

  const setStatus = (card, message) => {
    card.replaceChildren();
    const status = document.createElement('span');
    status.className = `${CARD_CLASS}__status`;
    status.textContent = message;
    card.append(status);
  };

  const fillNodeCard = (card, node) => {
    card.replaceChildren();
    const name = document.createElement('div');
    name.className = `${CARD_CLASS}__name`;
    name.textContent = node.name;
    appendOilRecipeLabel(name, node);
    card.append(name);
    for (const text of node.displayStats || []) {
      const line = document.createElement('span');
      line.className = `${CARD_CLASS}__line`;
      line.textContent = text;
      card.append(line);
    }
    if (node.reminderText?.length) {
      const reminder = document.createElement('span');
      reminder.className = `${CARD_CLASS}__reminder`;
      reminder.textContent = `说明：${node.reminderText.join('；')}`;
      card.append(reminder);
    }
  };

  const renderAnointEffect = async (content, anointName, recipeKey) => {
    const currentSerial = ++renderSerial;
    const renderKey = `${anointName}|${recipeKey}`;
    const existingCard = content.querySelector(`.${CARD_CLASS}`);
    if (existingCard?.dataset.renderKey === renderKey) {
      removeCards(existingCard);
      return;
    }
    removeCards();
    const card = createCard(renderKey);
    setStatus(card, '正在读取天赋效果…');
    content.append(card);
    try {
      const maps = await loadPassiveNodeMap();
      if (currentSerial !== renderSerial || !card.isConnected) return;
      const sameNameNodes = maps.byName[anointName] || [];
      const node = maps.byRecipe[recipeKey] || (sameNameNodes.length === 1 ? sameNameNodes[0] : null);
      if (!node) {
        const reason = sameNameNodes.length > 1 ? '未能读取当前三瓶圣油组合' : '当前天赋表中没有对应效果';
        setStatus(card, `已识别天赋“${anointName}”，但${reason}。`);
        return;
      }
      fillNodeCard(card, node);
    } catch (error) {
      if (currentSerial !== renderSerial || !card.isConnected) return;
      setStatus(card, `天赋效果读取失败：${error?.message || error}`);
    }
  };

  const syncVisibleRecipe = () => {
    const content = findVisibleRecipeContent();
    const anointName = readAnointName(content);
    const recipeKey = readSelectedOilRecipeKey();
    if (!content || !anointName) {
      ++renderSerial;
      removeCards();
      return;
    }
    const renderKey = `${anointName}|${recipeKey}`;
    const card = content.querySelector(`.${CARD_CLASS}`);
    if (card?.dataset.renderKey === renderKey) {
      removeCards(card);
      return;
    }
    renderAnointEffect(content, anointName, recipeKey);
  };

  const syncAll = () => {
    syncVisibleRecipe();
    syncEquipmentAnoints();
  };

  const scheduleSync = (() => {
    let timer = 0;
    return () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(syncAll, 30);
    };
  })();

  const setAltHeld = (held) => document.documentElement.classList.toggle(ALT_HIDDEN_CLASS, held);

  const startObserver = () => {
    installStyle();
    const observer = new MutationObserver((records) => {
      if (records.some((record) => record.type !== 'attributes'
        || record.target.matches?.('.equipment, .ant-modal, .ant-modal-wrap, [role="dialog"]')
        || record.target.closest?.('.equipment, .ant-modal, .ant-modal-wrap, [role="dialog"]')
        || record.target.querySelector?.('.equipment'))) scheduleSync();
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['class', 'style', 'hidden', 'aria-hidden', 'open'],
    });
    let pointerCleanupTimer = 0;
    const schedulePointerCleanup = () => {
      scheduleSync();
      window.clearTimeout(pointerCleanupTimer);
      pointerCleanupTimer = window.setTimeout(scheduleSync, 160);
    };
    document.addEventListener('pointerover', (event) => {
      const equipmentElement = event.target?.closest?.('.equipment');
      if (!equipmentElement || equipmentElement.contains(event.relatedTarget)) return;
      dismissedEquipment.delete(equipmentElement);
      scheduleSync();
    }, true);
    document.addEventListener('pointerout', (event) => {
      const equipmentElement = event.target?.closest?.('.equipment');
      if (equipmentElement && !equipmentElement.contains(event.relatedTarget)) {
        dismissedEquipment.add(equipmentElement);
        document.querySelectorAll(`.${EQUIPMENT_EFFECT_CLASS}`).forEach((card) => {
          if (card.__idlepoeOwner === equipmentElement) card.remove();
        });
      }
      schedulePointerCleanup();
    }, true);
    window.addEventListener('keydown', (event) => {
      if (event.key === 'Alt' || event.altKey) setAltHeld(true);
    }, true);
    window.addEventListener('keyup', (event) => {
      if (event.key === 'Alt') setAltHeld(false);
    }, true);
    window.addEventListener('blur', () => setAltHeld(false));
    window.addEventListener('resize', scheduleSync, { passive: true });
    window.addEventListener('scroll', scheduleSync, { passive: true, capture: true });
    scheduleSync();
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startObserver, { once: true });
  } else {
    startObserver();
  }
})();
} catch (error) {
  console.error('[玩法整合包] 涂油效果查看 初始化失败', error);
}
}
})();
