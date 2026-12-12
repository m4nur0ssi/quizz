(function (root) {
    const aliases = {
        u2: ['you too', 'you two', 'u two', 'iou tou', 'iou two'],
        acdc: ['ac dc', 'a c d c', 'acé dé cé'],
        inxs: ['in excess', 'ine excess'],
        'stayinalive': ["staying alive", "stayin alive"]
    };
    const normalize = value => String(value || '').toLowerCase().normalize('NFD')
        .replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
    function matches(text, target, extra = []) {
        const value = normalize(text), wanted = normalize(target);
        if (!value || !wanted) return false;
        return [wanted, ...(aliases[wanted] || []), ...extra].some(alias => {
            const clean = normalize(alias);
            return clean && (value === clean || (clean.length >= 5 && value.includes(clean)));
        });
    }
    function targetsFor(song, theme) {
        if (!song) return [];
        // Questions de culture générale : la bonne réponse et ses variantes.
        if (song.answer) return [song.answer, ...(song.aliases || [])].filter(Boolean);
        const branded = ['disney', 'clubdorothee', 'series', 'cartoons', 'movies'].includes(theme);
        const targets = branded ? [song.brand || song.title] :
            [song.artist === 'Générique' || song.artist === 'Soundtrack' ? '' : song.artist, song.title, song.brand];
        return [...targets, ...(song.aliases || [])].filter(Boolean);
    }
    // Strict comparison: used for on-screen choices (Arcade).
    function correct(text, song, theme) {
        return targetsFor(song, theme).some(target => matches(text, target));
    }

    // --- Tolerant comparison for spoken answers ---
    const FILLERS = new Set(['euh', 'heu', 'hum', 'bah', 'ben', 'alors', 'donc', 'cest', 'ce', 'est', 'ca', 'je', 'crois', 'pense', 'que', 'qui',
        'chanson', 'titre', 'groupe', 'chanteur', 'chanteuse', 'artiste', 'reponse', 'film', 'dessin', 'anime', 'serie', 'oui', 'voila', 'par', 'de', 'du', 'des', 'en', 'il', 'elle', 'sagit', 'agit', 'annee', 'cetait', 'etait']);
    const NUMBERS = { zero: '0', un: '1', une: '1', one: '1', deux: '2', two: '2', to: '2', too: '2', trois: '3', three: '3', quatre: '4', four: '4', for: '4',
        cinq: '5', five: '5', six: '6', sept: '7', seven: '7', huit: '8', eight: '8', neuf: '9', nine: '9', dix: '10', ten: '10', onze: '11',
        douze: '12', treize: '13', vingt: '20', trente: '30', quarante: '40', cinquante: '50', cent: '100', mille: '1000' };
    const words = value => String(value || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
        .replace(/[’']/g, ' ').replace(/&/g, ' et ').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean)
        .map(w => NUMBERS[w] || w);
    const cleanTarget = value => String(value || '').replace(/\(.*?\)|\[.*?\]/g, ' ')
        .replace(/\s(feat|ft|featuring)\.?\s.*$/i, ' ').replace(/\s-\s.*$/, ' ');
    // Rough phonetic key (French + English spellings) so "goldmann" ≈ "goldman", "nirvanna" ≈ "nirvana", "iou tou" ≈ "you too".
    function phon(word) {
        let w = word;
        if (/^\d+$/.test(w)) return w;
        w = w.replace(/ph/g, 'f').replace(/sch|sh/g, 'ch').replace(/th/g, 't').replace(/ck|qu|q/g, 'k')
            .replace(/c(?=[eiy])/g, 's').replace(/c/g, 'k').replace(/g(?=[eiy])/g, 'j').replace(/gu(?=[ei])/g, 'g')
            .replace(/x/g, 'ks').replace(/z/g, 's').replace(/oo/g, 'ou').replace(/w/g, 'ou')
            .replace(/eau|au/g, 'o').replace(/ee|ea/g, 'i').replace(/ai|ei/g, 'e').replace(/y/g, 'i')
            .replace(/ou/g, 'u').replace(/h/g, '').replace(/(.)\1+/g, '$1');
        if (w.length > 3) w = w.replace(/(e|s|t|d|x)+$/, '');
        return w;
    }
    function distance(a, b) {
        if (a === b) return 0;
        let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
        for (let i = 1; i <= a.length; i++) {
            const cur = [i];
            for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
            prev = cur;
        }
        return prev[b.length];
    }
    const allowed = len => len <= 3 ? 0 : len <= 5 ? 1 : len <= 9 ? 2 : Math.floor(len * 0.25);
    function fuzzyMatches(text, target) {
        const spokenAll = words(text);
        const spoken = spokenAll.filter(w => !FILLERS.has(w));
        const wanted = words(cleanTarget(target));
        const keyWanted = wanted.map(phon).join('');
        if (!spoken.length || !keyWanted) return false;
        // Réponses chiffrées (années, nombres) : le nombre exact doit avoir été prononcé.
        if (wanted.length && wanted.every(w => /^\d+$/.test(w))) {
            const digits = spokenAll.join(' ');
            return (' ' + digits + ' ').includes(' ' + wanted.join(' ') + ' ') || spokenAll.join('') === wanted.join('');
        }
        // Without the leading article too ("The Cure" -> "Cure", "Les Rita Mitsouko" -> "Rita Mitsouko").
        const variants = [wanted];
        if (wanted.length > 1 && ['the', 'le', 'la', 'les', 'l'].includes(wanted[0])) variants.push(wanted.slice(1));
        const sources = [spoken, spokenAll];
        return variants.some(variant => {
            const key = variant.map(phon).join('');
            if (key.length < 3) return false;
            const max = allowed(key.length);
            return sources.some(src => {
                const keys = src.map(phon);
                if (distance(keys.join(''), key) <= max) return true;
                for (let size = Math.max(1, variant.length - 1); size <= variant.length + 1; size++) {
                    for (let i = 0; i + size <= keys.length; i++) {
                        if (distance(keys.slice(i, i + size).join(''), key) <= max) return true;
                    }
                }
                return false;
            });
        });
    }
    // Spoken answers: strict match first, then tolerant phonetic match.
    function voiceCorrect(text, song, theme) {
        const base = targetsFor(song, theme);
        // Duos / featurings: naming one of the artists is enough when speaking.
        const parts = base.flatMap(t => String(t).split(/\s+(?:ft\.?|feat\.?|featuring|&|x)\s+/i)).filter(t => normalize(t).length >= 3);
        const targets = [...new Set([...base, ...parts])];
        return targets.some(target => matches(text, target) || matches(text, cleanTarget(target))) ||
            targets.some(target => fuzzyMatches(text, target));
    }
    function remaining(clock, now) {
        if (!clock || !Number.isFinite(clock.startedAt) || !Number.isFinite(clock.duration)) return 0;
        return Math.max(0, Math.ceil((clock.startedAt + clock.duration * 1000 - now) / 1000));
    }
    const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    const api = { aliases, normalize, matches, correct, voiceCorrect, fuzzyMatches, remaining, escapeHTML };
    root.QuizUtils = api;
    if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
