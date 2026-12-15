import { ABSURDITY_PRESETS } from '../config/defaults';
import { AbsurdityLevel, AppSettings, FishItem, LLMResponse, TrollType } from '../types';

export interface DialogueContext {
  eventType: LLMResponse['event_type'];
  username: string;
  comment?: string;
  giftName?: string;
  diamondValue?: number;
  isBigVip?: boolean;
  chaosKind?: TrollType;
  fish?: FishItem;
}

export function isCommentTooWeird(comment: string, chancePercent: number): boolean {
  const clean = comment.trim().toLowerCase();
  if (!clean) return false;

  // Explicit weird/troll triggers or gibberish
  const weirdPatterns = [
    /(.)\1{4,}/, // e.g. aaaaa, wkwkwk? wait repeated single char
    /(asdf|qwer|zxcv|jkl|hjkl)/i,
    /\b(aneh|ngawur|gila|bodoh|tolol|bau|jelek|hiu makan|lempar|usir|alien|bumi datar|kesurupan|pocong|kuntilanak|nyolong|maling)\b/i,
  ];
  if (weirdPatterns.some((re) => re.test(clean))) {
    return Math.random() < Math.max(0.65, chancePercent / 100);
  }
  // Very short nonsense or consonant-only mash
  if (clean.length >= 5 && !/[aiueo]/i.test(clean)) {
    return true;
  }
  return Math.random() * 100 < chancePercent * 0.45;
}

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

function formatUser(username: string): string {
  const clean = username.trim().replace(/^@+/, '');
  return `@${clean || 'penonton'}`;
}

function trimSpeech(text: string, maxWords = 15): string {
  const words = text.trim().split(/\s+/);
  if (words.length <= maxWords) return text.trim();
  return words.slice(0, maxWords).join(' ') + '...';
}

export class LLMConnector {
  private getSettings: () => AppSettings;

  constructor(getSettings: () => AppSettings) {
    this.getSettings = getSettings;
  }

  public async generateDialogue(ctx: DialogueContext): Promise<LLMResponse> {
    const settings = this.getSettings();
    const apiKey = settings.llm.apiKey.trim();
    const needsKey = settings.llm.preset !== 'ollama' && settings.llm.preset !== 'custom';

    // If evaluating a viewer comment locally (or before LLM), allow weird comments to trigger shark rejection!
    if (ctx.eventType === 'comment_reply' && ctx.comment && !apiKey && needsKey) {
      if (isCommentTooWeird(ctx.comment, settings.rhythm.sharkRejectionChance)) {
        return this.generateLocalFallback(
          { ...ctx, eventType: 'reject_shark' },
          settings.rhythm.absurdityLevel
        );
      }
    }

    if (!apiKey && needsKey) {
      return this.generateLocalFallback(ctx, settings.rhythm.absurdityLevel);
    }

    try {
      const prompt = this.buildUserPrompt(ctx, settings);
      const rawText = await this.callProvider(settings, prompt);
      const parsed = this.parseLLMJson(rawText, ctx);
      if (parsed) return parsed;
    } catch (err) {
      console.warn('[LLMConnector] Fallback ke dialog lokal karena error API:', err);
    }

    return this.generateLocalFallback(ctx, settings.rhythm.absurdityLevel);
  }

  public async testConnection(): Promise<{ ok: boolean; message: string }> {
    const settings = this.getSettings();
    const apiKey = settings.llm.apiKey.trim();
    const needsKey = settings.llm.preset !== 'ollama' && settings.llm.preset !== 'custom';

    if (!apiKey && needsKey) {
      return { ok: false, message: 'API Key belum diisi. Sistem saat ini memakai Smart Local Fallback.' };
    }

    try {
      const prompt = this.buildUserPrompt(
        {
          eventType: 'queue_ask',
          username: 'tes_koneksi',
        },
        settings
      );
      const raw = await this.callProvider(settings, prompt);
      const parsed = this.parseLLMJson(raw, { eventType: 'queue_ask', username: 'tes_koneksi' });
      if (parsed) {
        return {
          ok: true,
          message: `Berhasil! Respons Akamsi: "${parsed.speech_bubble}"`,
        };
      }
      return {
        ok: false,
        message: 'Terhubung ke API, tetapi format JSON tidak sesuai.',
      };
    } catch (err) {
      return {
        ok: false,
        message: `Gagal terhubung: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }

  private buildUserPrompt(ctx: DialogueContext, settings: AppSettings): string {
    const absurdity = ABSURDITY_PRESETS[settings.rhythm.absurdityLevel];
    const target = formatUser(ctx.username);

    const details: string[] = [
      `Gaya bahasa wajib: ${absurdity.promptDirective}`,
      `Event: ${ctx.eventType}`,
      `Target user: ${target}`,
    ];

    if (ctx.comment) {
      details.push(`Komentar user: "${ctx.comment}"`);
    }
    if (ctx.giftName) {
      details.push(
        `Gift diterima: "${ctx.giftName}" (${ctx.diamondValue ?? 1} diamond, VIP Besar: ${ctx.isBigVip ? 'Ya' : 'Tidak'})`
      );
    }
    if (ctx.fish) {
      details.push(
        `Hasil pancingan SUDAH DITENTUKAN SISTEM -> status: "${ctx.fish.rarity}", item_name: "${ctx.fish.name}", jenis: "${ctx.fish.kind || 'fish'}". Gunakan nilai ini persis di fishing_result. Jika jenis mystery, sebut sebagai benda misterius, bukan ikan biasa!`
      );
    }

    return details.join('\n');
  }

  private async callProvider(settings: AppSettings, userPrompt: string): Promise<string> {
    const { preset, baseUrl, apiKey, model, temperature, systemPrompt } = settings.llm;
    const cleanBase = baseUrl.replace(/\/+$/, '');
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 9000);

    try {
      if (preset === 'gemini') {
        const endpoint = `${cleanBase}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
        const res = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
            generationConfig: {
              temperature,
              responseMimeType: 'application/json',
            },
          }),
        });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}: ${await res.text()}`);
        }
        const data = await res.json();
        return data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
      }

      // OpenAI / OpenAI-compatible (Groq, DeepSeek, OpenRouter, Ollama, Custom)
      const endpoint = cleanBase.endsWith('/chat/completions')
        ? cleanBase
        : `${cleanBase}/chat/completions`;
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (apiKey) {
        headers.Authorization = `Bearer ${apiKey}`;
      }
      const res = await fetch(endpoint, {
        method: 'POST',
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          model,
          temperature,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
          response_format: preset === 'openai' || preset === 'groq' ? { type: 'json_object' } : undefined,
        }),
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}: ${await res.text()}`);
      }
      const data = await res.json();
      return data?.choices?.[0]?.message?.content || '';
    } finally {
      window.clearTimeout(timeout);
    }
  }

  private parseLLMJson(raw: string, ctx: DialogueContext): LLMResponse | null {
    if (!raw) return null;
    const cleaned = raw
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/```$/i, '')
      .trim();

    const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
    if (!jsonMatch) return null;

    try {
      const obj = JSON.parse(jsonMatch[0]);
      const speech = trimSpeech(String(obj.speech_bubble || obj.tts_voice_line || ''), 16);
      // The visible speech bubble is the single source of truth for spoken dialogue.
      if (!speech) return null;

      return {
        event_type: obj.event_type || ctx.eventType,
        target_user: String(obj.target_user || formatUser(ctx.username)),
        speech_bubble: speech,
        tts_voice_line: speech,
        banner_notification: String(obj.banner_notification || ''),
        gate_open: typeof obj.gate_open === 'boolean' ? obj.gate_open : ctx.eventType !== 'queue_ask',
        fishing_result: ctx.fish
          ? { status: ctx.fish.rarity, item_name: ctx.fish.name }
          : {
              status: obj.fishing_result?.status || 'common',
              item_name: obj.fishing_result?.item_name || 'Kuwe Gerong',
            },
      };
    } catch {
      return null;
    }
  }

  public generateLocalFallback(ctx: DialogueContext, level: AbsurdityLevel): LLMResponse {
    const user = formatUser(ctx.username);
    const comment = (ctx.comment || '').trim();
    const shortComment = comment.length > 26 ? `${comment.slice(0, 26)}...` : comment;

    if (ctx.eventType === 'queue_ask') {
      const banks: Record<AbsurdityLevel, string[]> = {
        1: [
          `Halo ${user}, kata-kata hari ini apa nih?`,
          `Selamat datang ${user}! Yuk tulis kata-katamu dulu.`,
          `Giliran ${user} nih! Ada pesan spesial malam ini?`,
        ],
        2: [
          `Kata-kata hari ini?`,
          `Halo ${user}, setor kata-kata dulu sebelum mancing!`,
          `Giliranmu ${user}, keluarin kata-kata andalanmu bos!`,
        ],
        3: [
          `Woi ${user}, mana kata-katamu? Jangan bengong doang!`,
          `Bayar tiket dulu pake kata-kata, ${user}!`,
          `Muka serius amat ${user}, sini setor kata-katamu!`,
        ],
        4: [
          `Heh ${user}, password gerbangnya apa? Jangan bilang nasi goreng!`,
          `Sebelum mancing, ${user} wajib baca mantra kata-kata dulu!`,
          `Deteksi aura ${user}... tolong ketik kata-kata penyelamat dunia!`,
        ],
      };
      const line = pick(banks[level]);
      return {
        event_type: 'queue_ask',
        target_user: user,
        speech_bubble: trimSpeech(line, 14),
        tts_voice_line: line,
        banner_notification: '',
        gate_open: false,
        fishing_result: { status: 'common', item_name: '' },
      };
    }

    if (ctx.eventType === 'afk_skip') {
      const banks: Record<AbsurdityLevel, string[]> = {
        1: [
          `${user} lagi diam ya? Baik, langsung silakan mancing saja!`,
          `Belum ada balasan dari ${user}, saya bukakan palangnya ya!`,
        ],
        2: [
          `Diam aja nih? Ya sudah, kucoba hokimu langsung!`,
          `Waduh ${user} ketiduran? Gas langsung mancing aja deh!`,
        ],
        3: [
          `Bisanya cuma melamun doang ${user}? Yaudah sana lempar kail!`,
          `Kelamaan mikir kayak mau skripsi, ${user}! Masuk aja sana!`,
        ],
        4: [
          `Sinyal otak ${user} lagi muter-muter. Palang kubuka jalur gaib!`,
          `Oke ${user} memilih mode patung. Silakan mancing pakai telepati!`,
        ],
      };
      const line = pick(banks[level]);
      return {
        event_type: 'afk_skip',
        target_user: user,
        speech_bubble: trimSpeech(line, 15),
        tts_voice_line: line,
        banner_notification: '',
        gate_open: true,
        fishing_result: { status: 'common', item_name: '' },
      };
    }

    if (ctx.eventType === 'reject_shark') {
      const banks: Record<AbsurdityLevel, string[]> = {
        1: [
          `Maaf ${user}, kata-katamu terlalu aneh! Terpaksa dilempar ke hiu ya!`,
          `Aduh ${user}, kalimatnya bikin ikan takut! Hiu, tolong urus!`,
        ],
        2: [
          `Woi ${user}, komen apaan tuh?! Lempar ke hiu aja nih orang!`,
          `Ngaco banget kata-katamu ${user}! Bye-bye, makan siang buat hiu!`,
        ],
        3: [
          `Komen sampah terdeteksi dari ${user}! Sekuriti hiu, langsung lahap!`,
          `Otakmu ketinggalan di darat ya ${user}? Nyebur sana jadi umpan hiu!`,
        ],
        4: [
          `ALARM KEANEHAN! ${user} terlalu absurd untuk bumi, kirim ke perut hiu!`,
          `Komen ${user} melanggar hukum fisika dermaga! Hiu, sikat bosku!`,
        ],
      };
      const line = pick(banks[level]);
      return {
        event_type: 'reject_shark',
        target_user: user,
        speech_bubble: trimSpeech(line, 15),
        tts_voice_line: line,
        banner_notification: `🦈 ${user} ditolak & dimakan hiu!`,
        gate_open: false,
        fishing_result: { status: 'zonk', item_name: 'Dimakan Hiu' },
      };
    }

    if (ctx.eventType === 'gift_chaos') {
      const kind = ctx.chaosKind || 'tornado';
      const gift = ctx.giftName || 'Gift Troll';
      const chaosBanks: Record<TrollType, { lines: string[]; banner: string }> = {
        meteor: {
          lines: [
            `AWAS METEOR! ${user} nge-bom dermaga pakai ${gift}!`,
            `LANGIT RUNTUH! Hujan meteor dari ${user} bikin antrean panik!`,
          ],
          banner: `☄️ ${user} kirim HUJAN METEOR!`,
        },
        wave: {
          lines: [
            `AWAS OMBAK TROLL dari ${user}! Pegangan semua, sultan ${gift} lewat!`,
            `WADUH ${user} nyawer ${gift}! Dermaga digoyang ombak besar!`,
          ],
          banner: `🌊 ${user} goyang dermaga pakai ${gift}!`,
        },
        lightning: {
          lines: [
            `JEDER! Petir Zeus dari ${user} nyambar antrean! Rambut keriting semua!`,
            `AWAS KESETRUM! ${user} nyuruh petir nyambar gerbang mancing!`,
          ],
          banner: `⚡ ${user} panggil PETIR ZEUS!`,
        },
        ufo: {
          lines: [
            `ALIEN DATANG! ${user} panggil UFO nyulik antrean ke luar angkasa!`,
            `TOLONG! Piring terbang kiriman ${user} nyedot penonton!`,
          ],
          banner: `🛸 ${user} panggil UFO PENCULIK!`,
        },
        shark_frenzy: {
          lines: [
            `PESTA HIU LAPAR! ${user} ngasih makan hiu pake penonton antrean!`,
            `DARURAT HIU! ${user} lempar antrean ke kawanan megalodon!`,
          ],
          banner: `🦈 ${user} buka PESTA HIU LAPAR!`,
        },
        tornado: {
          lines: [
            `GILA ${user} ngirim ${gift}! TORNADO DERMAGA! Semua antrean terpental!`,
            `DARURAT SULTAN! ${gift} dari ${user} menyapu bersih dermaga!`,
          ],
          banner: `🌪️ ${user} kirim TORNADO! Semua terpental!`,
        },
        mutation: {
          lines: [
            `WADUH! Gift ${gift} dari ${user} bikin penonton antrean kena mutasi! Ada yang jadi gepeng!`,
            `KUTUKAN MUTASI AKTIF! ${user} mengubah warga dermaga jadi karakter error!`,
          ],
          banner: `🧬 ${user} melepas KUTUKAN MUTASI!`,
        },
        akamsi_prank: {
          lines: [
            `LAH KOK AKAMSI YANG KENA?! ${user} nge-prank penjaga dermaga sampai oleng!`,
            `Aduh! Gift ${gift} dari ${user} bikin Akamsi lupa cara berdiri!`,
          ],
          banner: `🤡 ${user} BERHASIL NGE-PRANK AKAMSI!`,
        },
        dock_trap: {
          lines: [
            `AWAS PETI JATUH! ${user} memasang jebakan di tengah antrean!`,
            `KENA JEBAKAN! Gift ${gift} dari ${user} bikin warga dermaga terkurung!`,
          ],
          banner: `🪤 ${user} MENJATUHKAN JEBAKAN DERMAGA!`,
        },
        zombie_fish: {
          lines: [
            `AAAA IKAN ZOMBIE! ${user} membangkitkan lele dari kuburan laut!`,
            `DARURAT MAYAT HIDUP! Ikan zombie kiriman ${user} mengejar antrean!`,
          ],
          banner: `🧟 ${user} MEMBANGKITKAN IKAN ZOMBIE!`,
        },
      };
      const entry = chaosBanks[kind];
      const line = pick(entry.lines);
      return {
        event_type: 'gift_chaos',
        target_user: user,
        speech_bubble: trimSpeech(line, 15),
        tts_voice_line: line,
        banner_notification: entry.banner,
        gate_open: true,
        fishing_result: { status: 'common', item_name: '' },
      };
    }

    if (ctx.eventType === 'gift_vip') {
      const gift = ctx.giftName || 'Kopi';
      const isCoffee = /kopi|coffee/i.test(gift);
      const banner = isCoffee
        ? `${user} ngajak ngopi rame-rame!`
        : `${user} langsung maju ke depan!`;

      const banks: Record<AbsurdityLevel, string[]> = {
        1: [
          `Wah terima kasih ${gift}-nya ${user}! Silakan langsung ke depan!`,
          `Keren ${user} traktir ${gift}, jalur VIP langsung dibuka!`,
        ],
        2: [
          `Asik dapet ${gift} dari ${user}! Minggir semua, bos VIP lewat!`,
          `Mantap ${user}! Jalur tol VIP dibuka, langsung mancing!`,
        ],
        3: [
          `Buset sultan ${user} nyawer ${gift}! Yang antre harap sabar ya!`,
          `Gini dong pake ${gift}, palang langsung sujud buat ${user}!`,
        ],
        4: [
          `Waduh bau ${gift} dari ${user} bikin ikan langsung antre minta dipancing!`,
          `Aroma ${gift} ${user} menggetarkan dermaga! VIP teleport aktif!`,
        ],
      };
      const line = pick(banks[level]);
      return {
        event_type: 'gift_vip',
        target_user: user,
        speech_bubble: trimSpeech(line, 15),
        tts_voice_line: line,
        banner_notification: banner,
        gate_open: true,
        fishing_result: { status: 'common', item_name: '' },
      };
    }

    if (ctx.eventType === 'comment_reply') {
      const banks: Record<AbsurdityLevel, string[]> = {
        1: [
          `Keren katanya ${user}! Silakan masuk dan semoga hoki ya!`,
          `Sip "${shortComment}", bagus banget! Palang dibuka buat ${user}!`,
        ],
        2: [
          `Wih "${shortComment}"... dalem banget bos ${user}! Gas mancing!`,
          `Asik kata-katanya ${user}! Palang dibuka, buktikan hokimu!`,
          `Mantap ${user}, izin masuk disetujui! Lempar kailnya bos!`,
        ],
        3: [
          `Cuma "${shortComment}"? Yaudah deh kasian, masuk sana ${user}!`,
          `Kata-katamu agak meragukan sih ${user}, tapi palang kubuka aja deh!`,
          `Puitis banget kayak status galau, ${user}. Sana cobain laut!`,
        ],
        4: [
          `Kalimat "${shortComment}" bikin kepiting nangis terharu! Masuk ${user}!`,
          `Wah kata-kata ${user} mengandung micin 99 persen! Silakan mancing!`,
          `Oke valid! Laut langsung bergetar dengerin ${user}. Gas lempar kail!`,
        ],
      };
      const line = pick(banks[level]);
      return {
        event_type: 'comment_reply',
        target_user: user,
        speech_bubble: trimSpeech(line, 15),
        tts_voice_line: line,
        banner_notification: '',
        gate_open: true,
        fishing_result: { status: 'common', item_name: '' },
      };
    }

    // fish_result
    const fish = ctx.fish || { id: 'common_kuwe', name: 'Kuwe Gerong', emoji: '🐟', rarity: 'common', color: '#60a5fa' };
    let line = '';

    if (fish.kind === 'mystery') {
      const mysteryLines: Record<AbsurdityLevel, string[]> = {
        1: [`Wah ${user}, kamu menemukan ${fish.name}! Benda misterius dari dasar laut!`],
        2: [`BUSYET ${user}! Kailmu malah menarik ${fish.name}! Ini bukan ikan, bos!`],
        3: [`Hoki atau musibah nih ${user}? Dapat ${fish.name}, laut lagi iseng!`],
        4: [`ALARM DERMAGA! ${fish.name} berhasil keluar dari segitiga Bermuda!`],
      };
      line = pick(mysteryLines[level]);
    } else if (fish.rarity === 'zonk') {
      const zonkLines: Record<AbsurdityLevel, string[]> = {
        1: [`Yah dapat ${fish.name}, ${user}! Jangan menyerah, coba lagi nanti ya!`],
        2: [`Waduh ${user}, malah narik ${fish.name}! Sabar ya, balik antre dulu!`],
        3: [`Hokinya lagi cuti ya ${user}? Masa dapetnya ${fish.name} doang!`],
        4: [`Selamat ${user}! ${fish.name} ini pasti peninggalan Atlantis yang tersesat!`],
      };
      line = pick(zonkLines[level]);
    } else if (fish.rarity === 'secret') {
      const secretLines: Record<AbsurdityLevel, string[]> = {
        1: [`Luar biasa ${user}! Dapat IKAN SECRET ${fish.name}! Langsung naik perahu!`],
        2: [`GILA ${user}! Dapat ${fish.name} SECRET! Naik perahu sultan bos!`],
        3: [`Curang nih ${user} pake dukun mana?! Dapat ${fish.name} SECRET! Naik perahu!`],
        4: [`ALARM DERMAGA! ${user} mancing ${fish.name} dari dimensi lain! Naik perahu!`],
      };
      line = pick(secretLines[level]);
    } else if (fish.rarity === 'rare') {
      const rareLines: Record<AbsurdityLevel, string[]> = {
        1: [`Hebat ${user}! Kamu dapat ikan langka ${fish.name}! Yuk naik perahu!`],
        2: [`Gacor bos ${user}! Narik ${fish.name} langka! Langsung naik perahu!`],
        3: [`Wih hoki juga tanganmu ${user}, dapet ${fish.name}! Naik perahu sana!`],
        4: [`Astaga ${fish.name} ketipu umpan ${user}! Naik perahu sebelum dia protes!`],
      };
      line = pick(rareLines[level]);
    } else {
      const commonLines: Record<AbsurdityLevel, string[]> = {
        1: [`Mantap ${user}! Kamu dapat ${fish.name}! Silakan naik perahu!`],
        2: [`Mantap! Kamu dapat ${fish.name}! Naik perahu, bos!`],
        3: [`Lumayan lah ${user} dapet ${fish.name}, daripada pulang bawa angin. Naik perahu!`],
        4: [`${fish.name} resmi menjadi milik ${user}! Segera naik perahu menuju masa depan!`],
      };
      line = pick(commonLines[level]);
    }

    return {
      event_type: 'fish_result',
      target_user: user,
      speech_bubble: trimSpeech(line, 15),
      tts_voice_line: line,
      banner_notification: '',
      gate_open: false,
      fishing_result: {
        status: fish.rarity,
        item_name: fish.name,
      },
    };
  }
}
