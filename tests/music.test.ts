import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, sep } from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { demoTracks, makeDemoWav } from '../scripts/demo-audio.ts';
import { adjacentTrack, formatTime } from '../src/lib/music-format.ts';
import { loadMusicTracks } from '../src/lib/music-library.ts';

test('媒体时间格式化涵盖未加载和跨分钟', () => {
  assert.equal(formatTime(Number.NaN), '00:00');
  assert.equal(formatTime(Infinity), '00:00');
  assert.equal(formatTime(-3), '00:00');
  assert.equal(formatTime(65.9), '01:05');
});

test('切歌循环但不切换空清单、单首歌和未选择的清单', () => {
  assert.equal(adjacentTrack(0, -1, 3), 2);
  assert.equal(adjacentTrack(2, 1, 3), 0);
  assert.equal(adjacentTrack(-1, 1, 3), -1);
  assert.equal(adjacentTrack(0, -1, 1), 0);
  assert.equal(adjacentTrack(-1, 1, 0), -1);
});

test('两段静态示例与生成器一致，包含不同的可解码 PCM 数据', async () => {
  const files = await Promise.all(Object.entries(demoTracks).map(async ([name, melody]) => {
    const file = await readFile(new URL(`../public/media/music/${name}.wav`, import.meta.url));
    assert.deepEqual(file, Buffer.from(makeDemoWav(melody)));
    return file;
  }));
  assert.notDeepEqual(files[0], files[1]);
  for (const file of files) {
    // 同时校验头部、数据长度和波形，避免只生成能识别格式的静音文件。
    assert.equal(file.toString('ascii', 0, 4), 'RIFF');
    assert.equal(file.toString('ascii', 8, 16), 'WAVEfmt ');
    assert.equal(file.readUInt32LE(4), file.length - 8);
    assert.equal(file.readUInt16LE(20), 1);
    assert.equal(file.readUInt16LE(22), 1);
    assert.equal(file.readUInt32LE(24), 22050);
    assert.equal(file.readUInt16LE(34), 16);
    assert.equal(file.toString('ascii', 36, 40), 'data');
    assert.equal(file.readUInt32LE(40), file.length - 44);
    assert.ok((file.length - 44) / 44100 > 8);
    assert.ok(file.subarray(44).some((sample) => sample !== 0));
  }
});

test('按文件名识别和排序歌曲，配对同名封面并编码静态地址', async (context) => {
  const fixture = await mkdtemp(join(tmpdir(), 'blog-music-test-'));
  context.after(() => rm(fixture, { recursive: true }));
  const publicDir = pathToFileURL(`${fixture}${sep}`);
  const musicDir = new URL('media/music/', publicDir);
  // 空目录与 Git 不保留的缺失目录都应该显示空歌单。
  assert.deepEqual(await loadMusicTracks(publicDir, '/'), []);
  await mkdir(musicDir, { recursive: true });
  assert.deepEqual(await loadMusicTracks(publicDir, '/'), []);

  // 这里仅验证文件发现和配对，用空文件避免让测试依赖媒体解码器。
  const names = ['歌 10.mp3', '歌 2 +&%中文.MP3', '歌 2 +&%中文.jpg', '歌 2 +&%中文.WEBP',
    '歌 10-cover.png', '另一首.wav', '另一首.PNG', '.隐藏.mp3', '歌词.txt'];
  await Promise.all(names.map((name) => writeFile(new URL(encodeURIComponent(name), musicDir), '')));
  await mkdir(new URL('子目录.mp3/', musicDir));

  const tracks = await loadMusicTracks(publicDir, '/blog/');
  assert.deepEqual(tracks, [
    { title: '歌 2 +&%中文', src: '/blog/media/music/%E6%AD%8C%202%20+&%25%E4%B8%AD%E6%96%87.MP3', cover: '/blog/media/music/%E6%AD%8C%202%20+&%25%E4%B8%AD%E6%96%87.WEBP' },
    { title: '歌 10', src: '/blog/media/music/%E6%AD%8C%2010.mp3' },
    { title: '另一首', src: '/blog/media/music/%E5%8F%A6%E4%B8%80%E9%A6%96.wav', cover: '/blog/media/music/%E5%8F%A6%E4%B8%80%E9%A6%96.PNG' },
  ]);
});
