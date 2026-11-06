import json, os, re

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TARGET_JSON = os.path.join(BASE_DIR, "src", "data", "kaoyan1000Words.json")

# Load existing
with open(TARGET_JSON, "r", encoding="utf-8") as f:
    existing_words = json.load(f)

print(f"Loaded {len(existing_words)} existing words.")
existing_map = {w["word"].lower(): w for w in existing_words}

# Import RAW_DATA from integrate_translation_words.py
from integrate_translation_words import RAW_DATA

# High quality phonetic mapping for common academic/translation words
PHONETIC_MAP = {
    "biotic": "/baɪˈɒtɪk/",
    "stability": "/stəˈbɪləti/",
    "integrity": "/ɪnˈteɡrəti/",
    "distinctly": "/dɪˈstɪŋktli/",
    "shaky": "/ˈʃeɪki/",
    "valid": "/ˈvælɪd/",
    "roundabout": "/ˈraʊndəbaʊt/",
    "intrinsic": "/ɪnˈtrɪnzɪk/",
    "predatory": "/ˈpredətri/",
    "overwork": "/ˌəʊvəˈwɜːk/",
    "exterminate": "/ɪkˈstɜːmɪneɪt/",
    "fancied": "/ˈfænsid/",
    "flora": "/ˈflɔːrə/",
    "fauna": "/ˈfɔːnə/",
    "self-interest": "/ˌself ˈɪntrəst/",
    "lopsided": "/ˌlɒpˈsaɪdɪd/",
    "weaver": "/ˈwiːvə(r)/",
    "in-depth": "/ˌɪn ˈdepθ/",
    "assumption": "/əˈsʌmpʃn/",
    "erroneous": "/ɪˈrəʊniəs/",
    "sustain": "/səˈsteɪn/",
    "illusion": "/ɪˈluːʒn/",
    "presence": "/ˈprezns/",
    "embody": "/ɪmˈbɒdi/",
    "contention": "/kənˈtenʃn/",
    "justification": "/ˌdʒʌstɪfɪˈkeɪʃn/",
    "rationalization": "/ˌræʃnəlaɪˈzeɪʃn/",
    "exploitation": "/ˌeksplɔɪˈteɪʃn/",
    "superiority": "/suːˌpɪəriˈɒrəti/",
    "inferiority": "/ɪnˌfɪəriˈɒrəti/",
    "knee-jerk": "/ˈniː dʒɜːk/",
    "biographer": "/baɪˈɒɡrəfə(r)/",
    "sobering": "/ˈsəʊbərɪŋ/",
    "upside": "/ˈʌpsaɪd/",
    "array": "/əˈreɪ/",
    "characterize": "/ˈkærəktəraɪz/",
    "commonality": "/ˌkɒməˈnæləti/",
    "explicatory": "/ɪkˈsplɪkətəri/",
    "unification": "/ˌjuːnɪfɪˈkeɪʃn/",
    "generative": "/ˈdʒenərətɪv/",
    "equation": "/ɪˈkweɪʒn/",
    "simplification": "/ˌsɪmplɪfɪˈkeɪʃn/",
    "dimension": "/daɪˈmenʃn/",
    "universe": "/ˈjuːnɪvɜːs/",
    "entail": "/ɪnˈteɪl/",
    "trace": "/treɪs/",
    "constrained": "/kənˈstreɪnd/",
    "bewildering": "/bɪˈwɪldərɪŋ/",
    "courtship": "/ˈkɔːtʃɪp/",
    "ritual": "/ˈrɪtʃuəl/",
    "cognitive": "/ˈkɒɡnətɪv/",
    "comparative": "/kəmˈpærətɪv/",
    "trait": "/treɪt/",
    "consider": "/kənˈsɪdə(r)/",
    "universality": "/ˌjuːnɪvɜːˈsæləti/",
    "initiate": "/ɪˈnɪʃieɪt/",
    "innate": "/ɪˈneɪt/",
    "acquisition": "/ˌækwɪˈzɪʃn/",
    "dictate": "/dɪkˈteɪt/",
    "unfold": "/ʌnˈfəʊld/",
    "empirical": "/ɪmˈpɪrɪkl/",
    "constraint": "/kənˈstreɪnt/",
    "predict": "/prɪˈdɪkt/",
    "lineage": "/ˈlɪniɪdʒ/",
    "speculate": "/ˈspekjuleɪt/",
    "irrepressible": "/ˌɪrɪˈpresəbl/",
    "turbulence": "/ˈtɜːbjələns/",
    "sacred": "/ˈseɪkrɪd/",
    "crude": "/kruːd/",
    "composure": "/kəmˈpəʊʒə(r)/",
    "discernible": "/dɪˈsɜːnəbl/",
    "inarticulate": "/ˌɪnɑːˈtɪkjələt/",
    "demoralization": "/dɪˌmɒrəlaɪˈzeɪʃn/",
    "oppression": "/əˈpreʃn/",
    "vanish": "/ˈvænɪʃ/",
    "unfeasible": "/ʌnˈfiːzəbl/",
    "implicit": "/ɪmˈplɪsɪt/",
    "synthetic": "/sɪnˈθetɪk/",
    "biophilia": "/ˌbaɪəʊˈfɪliə/",
    "yearning": "/ˈjɜːnɪŋ/",
    "uncanny": "/ʌnˈkæni/",
    "poetic": "/pəʊˈetɪk/",
    "sensual": "/ˈsenʃuəl/",
    "mathematical": "/ˌmæθəˈmætɪkl/",
    "metaphysical": "/ˌmetəˈfɪzɪkl/",
    "exclusively": "/ɪkˈskluːsɪvli/",
    "articulate": "/ɑːˈtɪkjuleɪt/",
    "grasp": "/ɡrɑːsp/",
    "principally": "/ˈprɪnsəpli/",
    "revolutionary": "/ˌrevəˈluːʃənri/",
    "composition": "/ˌkɒmpəˈzɪʃn/",
    "hitherto": "/ˌhɪðəˈtuː/",
    "prevailing": "/prɪˈveɪlɪŋ/",
    "convention": "/kənˈvenʃn/",
    "harmony": "/ˈhɑːməni/",
    "continuity": "/ˌkɒntɪˈnjuːəti/",
    "abrupt": "/əˈbrʌpt/",
    "sonata": "/səˈnɑːtə/",
    "dynamics": "/daɪˈnæmɪks/",
    "volume": "/ˈvɒljuːm/",
    "intensity": "/ɪnˈtensəti/",
    "passage": "/ˈpæsɪdʒ/",
    "chaos": "/ˈkeɪɒs/",
    "imperative": "/ɪmˈperətɪv/",
    "plague": "/pleɪɡ/",
    "elevation": "/ˌelɪˈveɪʃn/",
    "render": "/ˈrendə(r)/",
    "span": "/spæn/",
    "wandering": "/ˈwɒndərɪŋ/",
    "diverse": "/daɪˈvɜːs/",
    "motivation": "/ˌməʊtɪˈveɪʃn/",
    "wilderness": "/ˈwɪldənəs/",
    "uncharted": "/ˌʌnˈtʃɑːtɪd/",
    "principal": "/ˈprɪnsəpl/",
    "modify": "/ˈmɒdɪfaɪ/",
    "projection": "/prəˈdʒekʃn/",
    "successive": "/səkˈsesɪv/",
    "transplant": "/trænsˈplɑːnt/",
    "peculiar": "/pɪˈkjuːliə(r)/",
    "sheer": "/ʃɪə(r)/",
    "shipload": "/ˈʃɪpləʊd/",
    "thriving": "/ˈθraɪvɪŋ/",
    "allot": "/əˈlɒt/",
    "unbearably": "/ʌnˈbeərəbli/",
    "inexpressible": "/ˌɪnɪkˈspresəbl/",
    "relief": "/rɪˈliːf/",
    "dense": "/dens/",
    "abundant": "/əˈbʌndənt/",
    "lumber": "/ˈlʌmbə(r)/",
    "potash": "/ˈpɒtæʃ/",
    "dye": "/daɪ/",
    "birthright": "/ˈbɜːθraɪt/",
    "heal": "/hiːl/",
    "mend": "/mend/",
    "reawaken": "/ˌriːəˈweɪkən/",
    "nutrition": "/njuˈtrɪʃn/",
    "self-esteem": "/ˌself ɪˈstiːm/",
    "unlearned": "/ˌʌnˈlɜːnd/",
    "resolve": "/rɪˈzɒlv/",
    "manage": "/ˈmænɪdʒ/",
    "surround": "/səˈraʊnd/",
    "cure-all": "/ˈkjʊər ɔːl/",
    "mundane": "/mʌnˈdeɪn/",
    "foe": "/fəʊ/",
    "conscience": "/ˈkɒnʃəns/",
    "predominance": "/prɪˈdɒmɪnəns/",
    "foreseeable": "/fɔːˈsiːəbl/",
    "diminish": "/dɪˈmɪnɪʃ/",
    "breadth": "/bredθ/",
    "consequently": "/ˈkɒnsɪkwəntli/",
    "self-contentedness": "/ˌself kənˈtentɪdnəs/",
    "monoglot": "/ˈmɒnəɡlɒt/",
    "graduate": "/ˈɡrædʒuət/",
    "bleak": "/bliːk/",
    "qualified": "/ˈkwɒlɪfaɪd/",
    "multilingual": "/ˌmʌltiˈlɪŋɡwəl/",
    "counterpart": "/ˈkaʊntəpɑːt/",
    "alongside": "/əˌlɒŋˈsaɪd/",
    "curriculum": "/kəˈrɪkjələm/",
    "fluency": "/ˈfluːənsi/",
    "outsourcing": "/ˈaʊtsɔːsɪŋ/",
    "spread": "/spred/",
    "slowdown": "/ˈsləʊdaʊn/",
    "slippage": "/ˈslɪpɪdʒ/",
    "anticipation": "/ænˌtɪsɪˈpeɪʃn/",
    "operating": "/ˈɒpəreɪtɪŋ/",
    "coincident": "/kəʊˈɪnsɪdənt/",
    "tragedy": "/ˈtrædʒədi/",
    "comedy": "/ˈkɒmədi/",
    "amateur": "/ˈæmətə(r)/",
    "medieval": "/ˌmediˈiːvl/",
    "farcical": "/ˈfɑːsɪkl/",
    "ignorant": "/ˈɪɡnərənt/",
    "choir": "/ˈkwaɪə(r)/",
    "chapel": "/ˈtʃæpl/",
    "pit": "/pɪt/",
    "exceptional": "/ɪkˈsepʃənl/",
    "student": "/ˈstjuːdnt/",
    "blossom": "/ˈblɒsəm/",
    "mere": "/mɪə(r)/",
    "inhabitant": "/ɪnˈhæbɪtənt/",
    "literature": "/ˈlɪtrətʃə(r)/",
    "purport": "/pəˈpɔːt/",
    "pernicious": "/pəˈnɪʃəs/",
    "anaemia": "/əˈniːmiə/",
    "lay": "/leɪ/",
    "dietary": "/ˈdaɪətəri/",
    "intriguing": "/ɪnˈtriːɡɪŋ/",
    "advancement": "/ədˈvɑːnsmənt/",
    "inflationary": "/ɪnˈfleɪʃənri/",
    "incorporate": "/ɪnˈkɔːpəreɪt/",
    "famed": "/feɪmd/",
    "metric": "/ˈmetrɪk/",
    "ambiguity": "/ˌæmbɪˈɡjuːəti/",
    "merit": "/ˈmerɪt/",
    "reproducible": "/ˌriːprəˈdjuːsəbl/",
    "explosion": "/ɪkˈspləʊʒn/",
    "departure": "/dɪˈpɑːtʃə(r)/",
    "favour": "/ˈfeɪvə(r)/",
    "flourish": "/ˈflɜːrɪʃ/",
    "disposition": "/ˌdɪspəˈzɪʃn/",
    "teaching": "/ˈtiːtʃɪŋ/",
    "eclipse": "/ɪˈklɪps/",
    "bridge": "/brɪdʒ/",
    "revelation": "/ˌrevəˈleɪʃn/",
    "theorise": "/ˈθɪəraɪz/",
    "brand": "/brænd/",
    "heresy": "/ˈherəsi/",
    "suppress": "/səˈpres/",
    "logician": "/ləˈdʒɪʃn/",
    "rationalist": "/ˈræʃnəlɪst/",
    "philosophy": "/fəˈlɒsəfi/",
    "reductionism": "/rɪˈdʌkʃənɪzəm/",
    "liberty": "/ˈlɪbəti/",
    "watershed": "/ˈwɔːtəʃed/",
    "enrollment": "/ɪnˈrəʊlmənt/",
    "economy": "/ɪˈkɒnəmi/",
    "entry": "/ˈentri/",
    "expansion": "/ɪkˈspænʃn/",
    "unevenly": "/ʌnˈiːvnli/",
    "manifest": "/ˈmænɪfest/",
    "proportion": "/prəˈpɔːʃn/",
    "manifestation": "/ˌmænɪfeˈsteɪʃn/",
    "socialization": "/ˌsəʊʃəlaɪˈzeɪʃn/",
    "faculty": "/ˈfæklti/",
    "predominantly": "/prɪˈdɒmɪnəntli/",
    "apprenticeship": "/əˈprentɪsʃɪp/",
    "weaken": "/ˈwiːkən/",
    "admit": "/ədˈmɪt/",
    "marked": "/mɑːkt/",
    "arrangement": "/əˈreɪndʒmənt/",
    "empowerment": "/ɪmˈpaʊəmənt/",
    "peninsula": "/pəˈnɪnsjələ/",
    "comprise": "/kəmˈpraɪz/",
    "titanic": "/taɪˈtænɪk/",
    "merciless": "/ˈmɜːsɪləs/",
    "plane": "/pleɪn/",
    "exacerbate": "/ɪɡˈzæsəbeɪt/",
    "emperor": "/ˈempərə(r)/",
    "marshal": "/ˈmɑːʃl/",
    "meritocracy": "/ˌmerɪˈtɒkrəsi/",
    "conservatism": "/kənˈsɜːvətɪzəm/",
    "birth": "/bɜːθ/",
    "read": "/riːd/",
    "break": "/breɪk/",
    "cryptographic": "/ˌkrɪptəˈɡræfɪk/",
    "epic": "/ˈepɪk/",
    "appendix": "/əˈpendɪks/",
    "cipher": "/ˈsaɪfə(r)/",
    "headquarters": "/ˌhedˈkwɔːtəz/",
    "obscure": "/əbˈskjʊə(r)/",
    "paper": "/ˈpeɪpə(r)/",
    "copious": "/ˈkəʊpiəs/",
    "dispatch": "/dɪˈspætʃ/",
    "tale": "/teɪl/",
    "fascinating": "/ˈfæsɪneɪtɪŋ/",
    "relevance": "/ˈreləvəns/",
    "ladder": "/ˈlædə(r)/",
    "exploration": "/ˌekspləˈreɪʃn/",
    "advertising": "/ˈædvətaɪzɪŋ/",
    "copy": "/ˈkɒpi/",
    "interpersonal": "/ˌɪntəˈpɜːsənl/",
    "personnel": "/ˌpɜːsəˈnel/",
    "narrative": "/ˈnærətɪv/",
    "simulate": "/ˈsɪmjuleɪt/",
    "accessible": "/əkˈsesəbl/",
    "automated": "/ˈɔːtəmeɪtɪd/",
    "prepared": "/prɪˈpeəd/",
    "release": "/rɪˈliːs/",
    "restricted": "/rɪˈstrɪktɪd/",
    "non-intrusive": "/ˌnɒn ɪnˈtruːsɪv/",
    "banner": "/ˈbænə(r)/",
    "folklore": "/ˈfəʊklɔː(r)/",
    "savanna": "/səˈvænə/",
    "bush": "/bʊʃ/",
    "grassland": "/ˈɡrɑːslænd/",
    "woodland": "/ˈwʊdlænd/",
    "acuity": "/əˈkjuːəti/",
    "waterhole": "/ˈwɔːtəhəʊl/",
    "occasion": "/əˈkeɪʒn/",
    "precisely": "/prɪˈsaɪsli/",
    "shortcut": "/ˈʃɔːtkʌt/",
    "navigation": "/ˌnævɪˈɡeɪʃn/",
    "choosy": "/ˈtʃuːzi/",
    "eater": "/ˈiːtə(r)/",
    "eyesight": "/ˈaɪsaɪt/",
    "volatile": "/ˈvɒlətaɪl/",
    "chemical": "/ˈkemɪkl/",
    "odor": "/ˈəʊdə(r)/",
    "signature": "/ˈsɪɡnətʃə(r)/",
    "visible": "/ˈvɪzəbl/",
    "herbivore": "/ˈhɜːbɪvɔː(r)/",
    "forage": "/ˈfɒrɪdʒ/",
    "freely": "/ˈfriːli/",
    "patch": "/pætʃ/",
    "secondly": "/ˈsekəndli/",
    "free-ranging": "/ˌfriː ˈreɪndʒɪŋ/",
    "presumably": "/prɪˈzjuːməbli/",
    "construct": "/kənˈstrʌkt/",
}

# Process each translation item
added_count = 0
updated_count = 0

for yr, raw_w, raw_m in RAW_DATA:
    w = raw_w.lower().strip()
    yr_str = str(yr)
    
    # If already in existing:
    if w in existing_map:
        target = existing_map[w]
        # Append year if not present
        cur_years = [y.strip() for y in target.get("exam_years", "").split(",") if y.strip()]
        if yr_str not in cur_years:
            cur_years.append(yr_str)
            target["exam_years"] = ",".join(sorted(cur_years))
        
        # If raw_m contains 熟词僻义 or has a special translation meaning:
        if "熟词僻义" in raw_m and "熟词僻义" not in target.get("meaning", ""):
            target["meaning"] = f"{raw_m} ｜ 翻译真题考点"
            target["category"] = "polymeaning"
        elif "熟词僻义" in raw_m and "熟词僻义" in target.get("meaning", ""):
            # enrich meaning
            target["category"] = "polymeaning"
        
        updated_count += 1
    else:
        # Determine category
        if "熟词僻义" in raw_m:
            cat = "polymeaning"
        elif any(k in raw_m for k in ["学", "论", "主义", "性", "认知", "结构", "体系", "理论", "机制"]):
            cat = "academic"
        elif w in ["biotic", "integrity", "intrinsic", "predatory", "explicatory", "unification", "generative", "dimension", "entail", "cognitive", "empirical", "demoralization", "synthetic", "biophilia", "metaphysical", "articulate", "continuity", "acuity", "volatile", "herbivore"]:
            cat = "academic"
        else:
            cat = "core"
            
        phonetic = PHONETIC_MAP.get(w, f"/{w}/")
        example = f"In the {yr_str} postgraduate English translation exam, '{w}' was tested with the meaning '{raw_m}'."
        
        new_entry = {
            "word": w,
            "phonetic": phonetic,
            "meaning": raw_m,
            "example": example,
            "frequency": 20,
            "level": "B" if cat == "academic" else "C",
            "category": cat,
            "exam_years": yr_str
        }
        existing_words.append(new_entry)
        existing_map[w] = new_entry
        added_count += 1

print(f"Updated existing words: {updated_count}")
print(f"Added new translation words: {added_count}")
print(f"Total words now in bank: {len(existing_words)}")

# Re-sort words by frequency descending, polymeaning & academic boosted
def sort_key(x):
    score = x.get("frequency", 10)
    if x.get("category") == "polymeaning":
        score += 60
    elif x.get("category") == "academic":
        score += 40
    return score

existing_words.sort(key=sort_key, reverse=True)

# Write back to kaoyan1000Words.json
with open(TARGET_JSON, "w", encoding="utf-8") as f:
    json.dump(existing_words, f, ensure_ascii=False, indent=2)

print(f"Saved {len(existing_words)} words to {TARGET_JSON}")
