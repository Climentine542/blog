import { readdir } from 'node:fs/promises';
import { parse } from 'node:path';

/** WAV 用于保留现有自制示例，新增歌曲可直接使用 MP3。 */
const audioExtensions = new Set(['.mp3', '.wav']);

/** 同一曲目有多张同名封面时，按此顺序选择一张。 */
const coverExtensions = ['.webp', '.jpg', '.jpeg', '.png'];

/** 按中文排序，并让文件名中的 2 排在 10 前面。 */
const trackOrder = new Intl.Collator('zh-CN', { numeric: true });

/** 从本地文件得到的单曲展示数据。 */
export interface MusicTrack {
  /** 文件名去掉音频扩展名后的显示名称。 */
  title: string;
  /** 浏览器访问音频文件的地址。 */
  src: string;
  /** 同名图片的地址；缺省时页面显示默认唱片。 */
  cover?: string;
}

/**
 * 在开发预览或静态构建时扫描音乐目录顶层，生成播放器所需曲目。
 * @param publicDir Astro 配置中的静态资源根目录。
 * @param base 站点发布路径前缀，例如 `/` 或 `/blog/`。
 * @returns 按文件名排序的曲目；音乐目录不存在或没有支持的音频时返回空数组。
 * @throws 目录因权限、路径类型或其他异常无法读取时，保留原错误方便排查。
 */
export async function loadMusicTracks(publicDir: URL, base: string): Promise<MusicTrack[]> {
  const folder = new URL('media/music/', publicDir);
  const entries = await readdir(folder, { withFileTypes: true }).catch((error: unknown) => {
    // 清空音乐后目录也可能不存在；其他读盘错误应暴露，避免误报为空歌单。
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return [];
    throw error;
  });

  // 仅用当前目录的普通文件，忽略子目录、链接和隐藏文件；保留实际文件名用于静态访问。
  const files = entries.filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
    .map((entry) => entry.name).sort().map((name) => parse(name));
  const fileIndex = new Map(files.map((file) => [`${file.name}${file.ext.toLowerCase()}`, file.base]));
  const urlPrefix = `${base.replace(/\/$/, '')}/media/music/`;

  // 比较前已按原始文件名排序，比较器视为同名的文件也有稳定的相对顺序。
  return files.filter((file) => audioExtensions.has(file.ext.toLowerCase()))
    .sort((first, second) => trackOrder.compare(first.name, second.name))
    .map((file) => {
      // 主文件名需完全一致；只忽略扩展名大小写，避免不同歌曲误用同张封面。
      const cover = coverExtensions.map((extension) => fileIndex.get(`${file.name}${extension}`)).find(Boolean);
      return {
        title: file.name,
        src: musicFileUrl(urlPrefix, file.base),
        ...(cover ? { cover: musicFileUrl(urlPrefix, cover) } : {}),
      };
    });
}

/**
 * 生成音频或封面的静态地址，保留可直接放在路径中的符号。
 * @param prefix 包含站点前缀和音乐文件夹的 URL 路径。
 * @param fileName 磁盘上的完整文件名，包含扩展名。
 * @returns 浏览器可请求的静态资源路径。
 */
function musicFileUrl(prefix: string, fileName: string): string {
  // 开发静态服务器用 decodeURI 查找文件；路径中允许的 &、+ 等需保留原样。
  // 单独编码 # 和 ?，避免浏览器把文件名后半段解析为片段或查询参数。
  return `${prefix}${encodeURI(fileName).replaceAll('#', '%23').replaceAll('?', '%3F')}`;
}
