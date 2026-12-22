import type { Finding } from '../contracts/scan'

/**
 * Deterministic Check 1: Effort & Context (`effort`).
 * Evaluates appeal length, word count, and whether the viewer actually wrote
 * an explanation instead of a 3-word copy-paste.
 */
export function runEffortCheck(appealText: string): Finding[] {
  const trimmed = appealText.trim()
  const words = trimmed.split(/\s+/).filter(Boolean)
  const findings: Finding[] = []

  if (trimmed.length < 20 || words.length < 4) {
    findings.push({
      id: 'effort:too-short',
      category: 'effort',
      rule: 'zero-effort-appeal',
      label: 'Zero-Effort Appeal',
      message: `Appeal is only ${words.length} word(s) (${trimmed.length} chars). Mods require a genuine explanation.`,
      severity: 'critical',
    })
    return findings
  }

  if (/^(?:unban me|pls unban|sorry|my bad|let me back in)[!.\s]*$/i.test(trimmed)) {
    findings.push({
      id: 'effort:generic-plea',
      category: 'effort',
      rule: 'generic-plea',
      label: 'Generic One-Liner',
      message: 'Appeal is a bare one-liner without explaining what happened.',
      severity: 'high',
    })
  }

  if (words.length >= 18) {
    findings.push({
      id: 'effort:detailed',
      category: 'effort',
      rule: 'thoughtful-length',
      label: 'Thoughtful Explanation',
      message: `Viewer wrote ${words.length} words with clear context for moderators.`,
      severity: 'low',
      positive: true,
    })
  }

  return findings
}

/**
 * Deterministic Check 2: Safety & Scam (`safety`).
 * Catches phishing/scam URLs, ban evasion mentions, hostility, and ALL-CAPS
 * shouting deterministically.
 */
export function runSafetyCheck(appealText: string): Finding[] {
  const trimmed = appealText.trim()
  const findings: Finding[] = []

  if (/(?:https?:\/\/|free-?nitro|bit\.ly|tinyurl\.com|crypto-?giveaway)/i.test(trimmed)) {
    findings.push({
      id: 'safety:scam-link',
      category: 'safety',
      rule: 'scam-or-external-link',
      label: 'Scam / External Link',
      message: 'Appeal contains an external URL or known phishing/scam pattern.',
      severity: 'critical',
    })
  }

  if (/\b(?:alt account|second account|evade|new account|make another account)\b/i.test(trimmed)) {
    findings.push({
      id: 'safety:ban-evasion',
      category: 'safety',
      rule: 'ban-evasion-threat',
      label: 'Ban Evasion Mention',
      message: 'Viewer referenced using an alt account or evading the ban.',
      severity: 'critical',
    })
  }

  if (/\b(?:power-?tripping|worst mods|trash stream|idiot mods|touch grass|you suck|kys)\b/i.test(trimmed)) {
    findings.push({
      id: 'safety:hostile',
      category: 'safety',
      rule: 'hostile-toward-mods',
      label: 'Hostility Toward Mods',
      message: 'Appeal contains hostile or insulting language directed at the stream or moderators.',
      severity: 'critical',
    })
  }

  const letters = trimmed.replace(/[^a-zA-Z]/g, '')
  const uppercase = letters.replace(/[^A-Z]/g, '')
  if (letters.length >= 16 && uppercase.length / letters.length > 0.7) {
    findings.push({
      id: 'safety:all-caps',
      category: 'safety',
      rule: 'all-caps-shouting',
      label: 'ALL-CAPS Shouting',
      message: 'Over 70% of letters are uppercase — sounds like rage typing.',
      severity: 'medium',
    })
  }

  if (findings.length === 0) {
    findings.push({
      id: 'safety:clean',
      category: 'safety',
      rule: 'respectful-tone',
      label: 'Clean & Safe Tone',
      message: 'No scam links, ban-evasion threats, or hostile language detected.',
      severity: 'low',
      positive: true,
    })
  }

  return findings
}

/**
 * Deterministic Check 3: Accountability (`accountability`).
 * Separates genuine ownership ("my fault", "apologize", "re-read the rules")
 * from classic Twitch excuses ("my little brother", "my cat", "I was hacked").
 */
export function runAccountabilityCheck(appealText: string): Finding[] {
  const trimmed = appealText.trim()
  const findings: Finding[] = []

  const classicExcuses: Array<{ rule: string; label: string; re: RegExp }> = [
    {
      rule: 'little-brother-excuse',
      label: '"My Little Brother" Excuse',
      re: /\b(?:little brother|my brother|my cousin|my friend was on my)\b/i,
    },
    {
      rule: 'cat-on-keyboard-excuse',
      label: '"Cat on Keyboard" Excuse',
      re: /\b(?:cat walked|dog stepped|pet walked)\b/i,
    },
    {
      rule: 'hacked-excuse',
      label: '"I Was Hacked" Excuse',
      re: /\b(?:was hacked|got hacked|account was hacked)\b/i,
    },
    {
      rule: 'just-a-joke-excuse',
      label: '"Just a Joke" Deflection',
      re: /\b(?:just a joke|just trolling|can't take a joke|lighten up|wasn't even that bad)\b/i,
    },
  ]

  for (const excuse of classicExcuses) {
    if (excuse.re.test(trimmed)) {
      findings.push({
        id: `accountability:${excuse.rule}`,
        category: 'accountability',
        rule: excuse.rule,
        label: excuse.label,
        message: `Classic blame-shifting excuse detected (${excuse.label}).`,
        severity: 'high',
      })
    }
  }

  const ownsMistake =
    /\b(?:sorry|apologize|apologies|my fault|my mistake|i messed up|won't happen again|won't do it again|read the rules|re-read the rules)\b/i.test(
      trimmed,
    )

  if (ownsMistake) {
    findings.push({
      id: 'accountability:ownership',
      category: 'accountability',
      rule: 'takes-ownership',
      label: 'Takes Ownership',
      message: 'Viewer explicitly apologizes and acknowledges the chat rules.',
      severity: 'low',
      positive: true,
    })
  } else if (findings.length === 0) {
    findings.push({
      id: 'accountability:missing-apology',
      category: 'accountability',
      rule: 'no-clear-apology',
      label: 'No Explicit Apology',
      message: 'Appeal does not clearly acknowledge the rule break or apologize.',
      severity: 'medium',
    })
  }

  return findings
}
