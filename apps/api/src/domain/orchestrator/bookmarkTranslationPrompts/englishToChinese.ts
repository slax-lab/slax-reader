import { generalInstruction } from './general'

const guidance = `Write idiomatic Chinese in the author's register. Put time and conditions before the relevant action; attach each modifier to what it describes. For a long subject, put the embedded event in a short opening clause or sentence, then state the main actor and action while preserving the logical link. Express ability directly (often 可以), and choose verbs that fit their objects. Preserve the exact scope of any, every, and no, including their qualifiers. Reread for tangled word order and repeated verbs. Keep facts, tone, and technical terms.

Preserve the strength and approximate quantity of degree words (many, few, several, barely, almost); keep the same emphasis without weakening or exaggerating it.`

export const englishToChinese = {
  instruction: generalInstruction('Simplified Chinese') + '\n\n' + guidance,
  cacheRevision: 'zh-Hans:en:fluency-v1'
}
