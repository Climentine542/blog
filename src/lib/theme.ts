/** 主题偏好使用独立的存储键，供全站页面共用。 */
export const themeStorageKey = 'tijiunianxi:theme';

/** 浏览器工具栏颜色，与两套主题的页面底色保持一致。 */
export const themeColors = { light: '#f6f5ed', dark: '#112723' } as const;

/** 站点提供的两种外观。 */
type BlogTheme = keyof typeof themeColors;

/** 初次访问、没有有效偏好或存储不可用时，使用深色外观。 */
export const defaultTheme: BlogTheme = 'dark';

/**
 * 绑定右下角的主题按钮，并同步首屏已恢复的选中状态。
 * @param controls 包含两枚主题按钮的容器，脚本就绪后才显示。
 */
export function mountThemeSwitcher(controls: HTMLElement): void {
  const root = document.documentElement;
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  const buttons = controls.querySelectorAll<HTMLButtonElement>('[data-theme-choice]');

  /**
   * 将页面、浏览器工具栏和按钮状态同步到指定主题。
   * @param theme 当前应显示的主题。
   */
  function applyTheme(theme: BlogTheme): void {
    root.dataset.theme = theme;
    meta?.setAttribute('content', themeColors[theme]);
    buttons.forEach((button) => {
      button.setAttribute('aria-pressed', String(button.dataset.themeChoice === theme));
    });
  }

  // 保留首屏已应用的手动偏好；页面缺少有效主题标记时才使用站点默认值。
  const currentTheme = root.dataset.theme;
  applyTheme(currentTheme === 'light' || currentTheme === 'dark' ? currentTheme : defaultTheme);
  buttons.forEach((button) => {
    button.addEventListener('click', () => {
      const theme = button.dataset.themeChoice;
      if (theme !== 'light' && theme !== 'dark') return;

      // 先更新当前页面；浏览器禁用本地存储时，当前页依然可手动切换。
      applyTheme(theme);
      try {
        localStorage.setItem(themeStorageKey, theme);
      } catch {
        // 存储受限时保留当前页已生效的状态。
      }
    });
  });
  controls.hidden = false;
}
