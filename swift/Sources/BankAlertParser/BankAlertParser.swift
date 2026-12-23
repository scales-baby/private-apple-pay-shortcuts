// Turns the text of a bank alert into a spend, or throws the text away.
// One file, Foundation only, no network, no logging.
//
// This is typescript/parser.ts in Swift. That file explains the three gates.
// The test suite fails if the two pattern lists drift apart.

import Foundation

public enum Bank: String, Sendable, CaseIterable {
    case dbs = "DBS", ocbc = "OCBC", uob = "UOB", chase = "Chase", monzo = "Monzo"
}

public struct Spend: Equatable, Sendable {
    public enum Kind: String, Sendable { case card, transfer }
    public let bank: Bank
    public let kind: Kind
    /// Decimal text such as "1234.50". Never a Double.
    public let amount: String
    /// ISO 4217 code.
    public let currency: String
    /// Shop or person. Nil when nothing readable was left after scrubbing.
    public let payee: String?
    public let cardLast4: String?
}

public enum Rejection: String, Sendable {
    /// Smells like a one-time code or a sign-in message.
    case security
    /// Declined, refunded, incoming, not yet charged.
    case notASpend = "not-a-spend"
    /// Wording we do not know.
    case unrecognised
    /// A number or currency that could be read two ways.
    case unclearAmount = "unclear-amount"
}

/// A rejection never carries any part of the message.
public enum AlertResult: Equatable, Sendable {
    case spend(Spend)
    case rejected(Rejection)
}

public enum BankAlertParser {
    static let maxLength = 2000

    // Matched against folded text: lower case, no accents, single spaces.
    static let security: [String] = [
        #"(?<![a-z])[o0][^a-z0-9]{0,3}t[^a-z0-9]{0,3}ps?(?![a-z])|otps?(?![a-z])"#,
        #"(?<![a-z])one[^a-z0-9]{0,3}time|single[^a-z0-9]?use"#,
        #"pass[^a-z0-9]{0,3}(?:code|word|phrase|key)|p[a@4]ssw[o0]rd"#,
        #"c[o0]d[e3]s?(?![a-z])|(?<![a-z])kod[eu]?(?![a-z])"#,
        #"(?<![a-z])(?:pin|tac|cvv|cvc|csc|mfa|2fa)s?(?![a-z])|(?<![a-z])[a-z]?tan:? (?:is |lautet )?[0-9]"#,
        // The same words with gaps: "c o d e", "P.I.N".
        #"(?<![a-z0-9])(?:c[^a-z0-9]{1,3}[o0][^a-z0-9]{1,3}d[^a-z0-9]{1,3}[e3]|p[^a-z0-9]{1,3}i[^a-z0-9]{1,3}n|t[^a-z0-9]{1,3}a[^a-z0-9]{1,3}c)(?![a-z])"#,
        #"(?:two|2|multi)[^a-z0-9]?(?:factor|step)|3[^a-z0-9]?d[^a-z0-9]?secure"#,
        #"(?:security|confirmation|activation|secret|signing|temporary|challenge) (?:number|no|digits)"#,
        #"authenticat|verif(?:y|ied|ication)|authori[sz](?:ation|ing)|approv(?:e|al)(?![a-z])"#,
        // "If you did not authorise this" closes many honest alerts, so it is allowed.
        #"(?<!not )(?<!n't )(?<!never )(?<!not make or )(?<![a-z])authori[sz]e(?![a-z])"#,
        #"(?:do not|don't|dont|never|not to)(?: ever)? (?:share|disclose|reveal|forward|give|tell|send)"#,
        #"(?<![a-z])(?:use|enter|key in|input|type|submit|quote|provide):? (?:[a-z]+ ){0,3}[0-9](?:[ -]?[0-9]){3,7}(?![0-9])"#,
        #"[0-9]{3,8} (?:is|as) your|(?<![a-z])to (?:complete|confirm|finish|finali[sz]e|proceed|validate|continue)(?![a-z])"#,
        #"(?:valid|expir(?:es?|ing|y))[^.]{0,20}(?:[0-9]|(?<![a-z])(?:a|one|few)) ?(?:min|sec)"#,
        #"(?<![a-z])(?:log|sign)(?:ging|ged|ing|ed)?[^a-z0-9]?(?:in|on with)(?![a-z])"#,
        #"(?<![a-z])(?:codigo|clave|contrasena|codice|senha|mot de passe|sandi|pengesahan|kata laluan|jangan (?:kongsi|beri|berikan|dedahkan))(?![a-z])|kennwort|engangs"#,
        #"验证码|驗證碼|校验码|校驗碼|动态码|動態碼|密码|密碼|口令|一次性|认证码|認證碼|確認番号|認証|暗証|ワンタイム|인증|비밀번호|รหส|koд|пapoль|رمز|ओटीपी|קוד"#,
        // Digits in any form other than 0 to 9: other scripts, circled, keycap, Han.
        #"(?![0-9])\p{Nd}|[\p{No}\p{Nl}\p{Me}]|[〇零一二三四五六七八九]{3}"#,
    ]

    // Matched against folded text with everything but letters and digits removed.
    static let squeezed: [String] = [
        #"password|passcode|onetimep|onetimecode|verificationcode|securitycode"#,
    ]

    static let notASpend: [String] = [
        #"(?<![a-z])(?:declined|unsuccessful|rejected|failed|blocked|denied|void(?:ed)?|cancell?ed|revers(?:ed|al)|refund(?:s|ed)?|credited|incoming)(?![a-z])"#,
        #"not (?:been )?(?:successful|completed|processed)|(?:was|were|been|is) not (?:been )?(?:approved|authori[sz]ed)|could not be|you(?: have|'ve)? received"#,
        #"(?:will|to|about to) be (?:charged|deducted|debited|billed|paid|processed)|(?:is|payment|due) due(?![a-z])"#,
        #"(?:reply|respond|text) (?:with )?(?:yes|no|y|n|1|2)(?![a-z0-9])"#,
        // Still waiting for you to say yes.
        #"(?<![a-z])(?:tap to|to allow|waiting for|awaiting|needs? your|is this you|accept or|open [a-z]+ to)(?![a-z])"#,
    ]

    // Digits allowed after a matched spend. Any other run of four or more is a code.
    static let harmlessTail: [String] = [
        #"(?:call|hotline|tel|phone|contact)(?: (?:us|our|now|at|on|24/7|fraud|hotline)){0,6}:? ?\+?[0-9](?:[ -]?[0-9]){6,13}(?![0-9])|[0-9][0-9,]*\.[0-9]{2}(?![0-9])"#,
    ]

    // Removed from a payee: mixed words like "KX7Q2M", then four or more digits.
    static let scrub: [String] = [
        #"(?<![\p{L}\p{N}])(?=[\p{L}\p{N}]{5})\p{L}*[0-9]+\p{L}+[0-9][\p{L}\p{N}]*"#,
        #"[0-9](?:[^\p{L}\p{N}]{0,3}[0-9]){3,}"#,
    ]

    static let macros: [(String, String)] = [
        ("{PRE}", #"^(?:(?:dbs|posb|dbs/posb|ocbc|uob|chase|monzo)(?: [a-z]+){0,2} ?[:-] ?)?(?:(?:card )?transaction alert ?[:-] ?)?(?:dear [a-z/ ]{2,30}, ?)?"#),
        ("{AMT}", #"(?<cur>[a-z]{1,2}\$|\$|£|€|[a-z]{3}|rm) ?(?<num>[0-9][0-9,]*(?:\.[0-9]{2})?)(?![0-9,.])"#),
        ("{CARD}", #"(?<card>[0-9]{4})(?![0-9])"#),
        ("{PAYEE}", #"(?<payee>[^\n]{2,60}?)"#),
        ("{WHEN}", #"(?:[0-9]{1,2}(?:[/-][0-9]{1,2}(?:[/-](?:20)?[0-9]{2})?| ?(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]{0,6}(?: (?:20)?[0-9]{2}(?![0-9:]))?)|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]{0,6} [0-9]{1,2}(?:,? 20[0-9]{2})?)(?:,? (?:at )?[0-9]{1,2}[:.][0-9]{2}(?: ?[ap]m)?(?: \(?[a-z]{2,4}\)?)?)?"#),
        // Where a date ends, and where a payee ends when it is the last field.
        ("{STOP}", #"(?=[ .,;\n]|$)"#),
        ("{END}", #"(?=$|\n|\.$|\.\n|;|, if |\. (?:if|call|not|didn't|for|please|contact|thank|avail|view)(?![a-z])|(?<! st)(?<! dr)(?<! mr)(?<! mrs)(?<! mt)(?<! no)(?<! co)(?<! pte)(?<![ .][a-z])\. )"#),
    ]

    struct Template {
        let bank: Bank
        let kind: Spend.Kind
        /// True when the wording does not name the bank, so the caller must.
        let needsHint: Bool
        let pattern: String
    }

    static let templates: [Template] = [
        Template(bank: .dbs, kind: .card, needsHint: false, pattern: #"{PRE}a transaction of {AMT} was made with your (?:dbs/posb|dbs|posb)(?: [a-z]+){0,2} card ending {CARD} on {WHEN} at {PAYEE}{END}"#),
        Template(bank: .dbs, kind: .card, needsHint: false, pattern: #"{PRE}your (?:dbs/posb|dbs|posb)(?: [a-z]+){0,2} card ending {CARD} was used for {AMT} on {WHEN} at {PAYEE}{END}"#),
        Template(bank: .dbs, kind: .card, needsHint: false, pattern: #"^(?:card )?transaction alert\ndate & time: {WHEN}\namount: {AMT}\nfrom: (?:dbs/posb|dbs|posb) card ending {CARD}\nto: {PAYEE}{END}"#),
        Template(bank: .dbs, kind: .transfer, needsHint: false, pattern: #"^(?:dbs/posb|dbs|posb)(?: alert)? ?[:-] ?you made a paynow transfer of {AMT} to {PAYEE} on {WHEN}{STOP}"#),
        Template(bank: .ocbc, kind: .card, needsHint: false, pattern: #"{PRE}your ocbc(?: [a-z]+| [0-9]{3}){0,3} card ending {CARD} was used for {AMT} at {PAYEE} on {WHEN}{STOP}"#),
        Template(bank: .ocbc, kind: .card, needsHint: false, pattern: #"^ocbc(?: alert)? ?[:-] ?your card ending {CARD} was charged {AMT} at {PAYEE} on {WHEN}{STOP}"#),
        Template(bank: .ocbc, kind: .transfer, needsHint: false, pattern: #"^ocbc(?: alert)? ?[:-] ?you have sent {AMT} via paynow to {PAYEE} on {WHEN}{STOP}"#),
        Template(bank: .uob, kind: .card, needsHint: false, pattern: #"{PRE}a transaction of {AMT} was made with your uob(?: [a-z]+){0,2} card ending {CARD} on {WHEN} at {PAYEE}{END}"#),
        Template(bank: .uob, kind: .card, needsHint: false, pattern: #"{PRE}your uob(?: [a-z]+){0,2} card ending {CARD} was charged {AMT} at {PAYEE}(?: on {WHEN})?{END}"#),
        Template(bank: .chase, kind: .card, needsHint: false, pattern: #"^chase(?: [a-z]+){0,4}(?: \(\.{3}{CARD}\))? ?: ?you made an? {AMT} transaction with {PAYEE} on {WHEN}{STOP}"#),
        Template(bank: .chase, kind: .card, needsHint: true, pattern: #"^you made an? {AMT} transaction with {PAYEE} on {WHEN}{STOP}"#),
        Template(bank: .chase, kind: .card, needsHint: false, pattern: #"^chase acct {CARD} ?: ?your {AMT} debit card transaction to {PAYEE} on {WHEN}{STOP}"#),
        Template(bank: .monzo, kind: .card, needsHint: false, pattern: #"^monzo ?: ?you (?:spent|paid) {AMT} at {PAYEE}{END}"#),
        Template(bank: .monzo, kind: .card, needsHint: true, pattern: #"^you (?:spent|paid) {AMT} at {PAYEE}{END}"#),
        Template(bank: .monzo, kind: .card, needsHint: true, pattern: #"^{AMT} (?:spent )?at {PAYEE}{END}"#),
        Template(bank: .monzo, kind: .transfer, needsHint: true, pattern: #"^you (?:sent|paid) {AMT} to {PAYEE}{END}"#),
    ]

    private static let marks = [
        "S$": "SGD", "US$": "USD", "A$": "AUD", "AU$": "AUD", "C$": "CAD", "CA$": "CAD", "HK$": "HKD",
        "NZ$": "NZD", "NT$": "TWD", "RM": "MYR", "£": "GBP", "€": "EUR",
    ]
    private static let codes = Set("SGD USD GBP EUR AUD CAD NZD HKD TWD CNY JPY KRW MYR IDR THB PHP VND INR CHF SEK NOK DKK AED PLN CZK HUF TRY ZAR BRL MXN".split(separator: " ").map(String.init))
    private static let noMinorUnits: Set<String> = ["JPY", "KRW", "VND", "IDR", "HUF"]

    // Letters from other alphabets that look like Latin ones, in pairs.
    private static let lookalikes: [Unicode.Scalar: Unicode.Scalar] = {
        let all = Array("аaвbсcԁdеeнhіiкkмmоoрpѕsтtуyхxøoαaεeιiκkνvοoρpτtᴏoᴛtᴘp".unicodeScalars)
        return Dictionary(uniqueKeysWithValues: stride(from: 0, to: all.count, by: 2).map { (all[$0], all[$0 + 1]) })
    }()

    // Every pattern is a constant. One that does not compile must stop the
    // tests, because a dead pattern in the security list would let a code through.
    private static func compile(_ pattern: String, _ options: NSRegularExpression.Options = []) -> NSRegularExpression {
        do { return try NSRegularExpression(pattern: pattern, options: options) } catch { preconditionFailure("Bad pattern: \(pattern)") }
    }

    private static let securityRegex = security.map { compile($0) }
    private static let squeezedRegex = squeezed.map { compile($0) }
    private static let notASpendRegex = notASpend.map { compile($0) }
    private static let templateRegex = templates.map { template in
        (template, compile(macros.reduce(template.pattern) { $0.replacingOccurrences(of: $1.0, with: $1.1) }, .caseInsensitive))
    }

    private static func matchesAny(_ list: [NSRegularExpression], _ text: String) -> Bool {
        let whole = NSRange(text.startIndex..., in: text)
        return list.contains { $0.firstMatch(in: text, range: whole) != nil }
    }

    private static func replace(_ pattern: String, _ text: String, _ with: String) -> String {
        text.replacingOccurrences(of: pattern, with: with, options: .regularExpression)
    }

    /// Plain digits and spaces, no invisible characters, no emoji. Keeps case.
    static func normalise(_ raw: String) -> String {
        var out = String.UnicodeScalarView()
        for scalar in raw.precomposedStringWithCompatibilityMapping.unicodeScalars {
            switch scalar.value {
            // Emoji that are really letters, such as a red square "P".
            case 0x1F150...0x1F169: out.append(Unicode.Scalar(65 + scalar.value - 0x1F150)!)
            case 0x1F170...0x1F189: out.append(Unicode.Scalar(65 + scalar.value - 0x1F170)!)
            case 0x1F1E6...0x1F1FF: out.append(Unicode.Scalar(65 + scalar.value - 0x1F1E6)!)
            case 0xFE00...0xFE0F: continue
            case 0x2018, 0x2019, 0x2BC, 0x60: out.append("'")
            case 0x2010...0x2015, 0x2212: out.append("-")
            case 0x0A, 0x0D, 0x85, 0x2028, 0x2029: out.append("\n")
            default:
                switch scalar.properties.generalCategory {
                case .format: continue
                case .otherSymbol: out.append(" ")
                default: out.append(scalar.properties.isWhitespace ? " " : scalar)
                }
            }
        }
        return replace(" ?\n[ \n]*", replace(" +", String(out), " "), "\n").trimmingCharacters(in: .whitespacesAndNewlines)
    }

    private static func fold(_ text: String) -> String {
        var out = String.UnicodeScalarView()
        for scalar in text.decomposedStringWithCompatibilityMapping.lowercased().unicodeScalars
        where scalar.properties.generalCategory != .nonspacingMark {
            out.append(scalar == "\n" ? " " : lookalikes[scalar] ?? scalar)
        }
        return String(out).precomposedStringWithCanonicalMapping
    }

    // Gate 1.
    private static func looksLikeSecurityMessage(_ raw: String) -> Bool {
        let folded = fold(normalise(raw))
        return matchesAny(securityRegex, folded) || matchesAny(squeezedRegex, replace("[^a-z0-9]+", folded, ""))
    }

    private static func readMoney(_ mark: String, _ digits: String, _ bank: Bank) -> (amount: String, currency: String)? {
        let upper = mark.uppercased()
        // A bare "$" means US dollars only in Chase's own wording.
        guard let currency = marks[upper] ?? (codes.contains(upper) ? upper : upper == "$" && bank == .chase ? "USD" : nil) else { return nil }
        let parts = digits.split(separator: ".").map(String.init)
        let whole = parts[0]
        let cents = parts.count > 1 ? parts[1] : nil
        let grouped = whole.range(of: "^[0-9]{1,3}(?:,[0-9]{3})+$", options: .regularExpression) != nil
        if whole.contains(","), !grouped { return nil }
        // "SGD 482913" is more likely a code in the wrong place than a price.
        // Without cents, only short amounts and grouped yen-style amounts pass.
        if cents == nil, whole.count > 3, !(grouped && noMinorUnits.contains(currency)) { return nil }
        let units = replace("^0+(?=[0-9])", whole.replacingOccurrences(of: ",", with: ""), "")
        guard units.count <= 9, digits.contains(where: { ("1"..."9").contains($0) }) else { return nil }
        return (cents.map { "\(units).\($0)" } ?? units, currency)
    }

    // Gate 3, for the payee.
    private static func scrubPayee(_ raw: String) -> String? {
        var name = scrub.reduce(raw) { replace($1, $0, " ") }
        name = replace(" +", replace("[(][ ()]*[)]", name, " "), " ")
        name = replace("^[ *#.,:;/_-]+|[ *#.,:;/_-]+$", name, "")
        return name.unicodeScalars.contains { $0.properties.isAlphabetic } ? name : nil
    }

    // Gate 3, for whatever follows the spend.
    private static func tailHoldsCode(_ tail: String) -> Bool {
        let left = harmlessTail.reduce(tail) { replace("(?i)" + $1, $0, " ") }
        return scrub.contains { left.range(of: $0, options: .regularExpression) != nil }
    }

    /// Pass `bank` when you know which app sent the alert. Wording that does not
    /// name its bank is only read when you do.
    public static func parse(_ raw: String, bank: Bank? = nil) -> AlertResult {
        guard raw.utf16.count <= maxLength else { return .rejected(.unrecognised) }
        if looksLikeSecurityMessage(raw) { return .rejected(.security) }
        let text = normalise(raw)
        if matchesAny(notASpendRegex, fold(text)) { return .rejected(.notASpend) }

        for (template, regex) in templateRegex {
            if let bank { if bank != template.bank { continue } } else if template.needsHint { continue }
            guard let match = regex.firstMatch(in: text, range: NSRange(text.startIndex..., in: text)) else { continue }
            func group(_ name: String) -> String? {
                guard template.pattern.contains("{CARD}") || name != "card" else { return nil }
                return Range(match.range(withName: name), in: text).map { String(text[$0]) }
            }
            if let end = Range(match.range, in: text)?.upperBound, tailHoldsCode(String(text[end...])) { return .rejected(.security) }
            guard let money = readMoney(group("cur") ?? "", group("num") ?? "0", template.bank) else { return .rejected(.unclearAmount) }
            return .spend(Spend(bank: template.bank, kind: template.kind, amount: money.amount, currency: money.currency,
                                payee: scrubPayee(group("payee") ?? ""), cardLast4: group("card")))
        }
        return .rejected(.unrecognised)
    }
}
