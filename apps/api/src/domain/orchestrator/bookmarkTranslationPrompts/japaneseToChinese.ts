import { generalInstruction } from './general'

const guidance = `Write each unit as a coherent Simplified Chinese passage. Use natural Chinese word order and collocations. Work out how the surrounding sentences connect, and express that relationship through the wording and cadence of the whole Chinese sentence. For a topic shift, lead with the new topic or action in a way a Chinese writer would use. Carry softening into the phrasing where it belongs. Render genuine hesitation, estimates, and surprise in the author's register. Reread the complete Chinese passage and refine awkward sentence joins while preserving facts and qualifications.

Before wording a sentence with a discourse opener (for example まあ、さて、ところで、うーん or えっ), use the adjacent sentences to decide the opener's function: redirecting to a new topic or recommendation, showing stance or making a concession, hesitating, or expressing surprise. The same Japanese opener can have different functions. First decide the function silently, then translate the whole sentence in natural Chinese. For a redirect, let the new topic, condition, or suggestion carry the transition; a standalone reaction would read as hesitation or surprise when none was intended. When the author is genuinely hesitant, hedging, conceding, or surprised, carry that attitude and degree of certainty in the Chinese wording and cadence. Use ordinary written Chinese for narration and preserve conversational tone in dialogue. Keep content, names, and protected markers intact. Output translations only, without the classifications.

Examples from unrelated material:
JA: 夕方になると窓から海が見えます。まあ、車で来る方は手前の坂道にご注意を。雨の日は滑りやすくなります。
ZH: 傍晚从窗户就能看到海。开车来的话，留意快到时的那段坡道，下雨天容易打滑。
JA: うーん、今決めていいのか迷っています。もう一度数字を見てからにしましょう。
ZH: 嗯……现在就定下来，我还有点犹豫。我们再核对一遍数字吧。
JA: まあ、ここでお会いするなんて！お元気でしたか？
ZH: 哎呀，居然在这儿遇见您！您最近好吗？`

export const japaneseToChinese = {
  instruction: generalInstruction('Simplified Chinese', 'natural, idiomatic Chinese prose') + '\n\n' + guidance,
  cacheRevision: 'zh-Hans:ja:fluency-v1'
}
