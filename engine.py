"""Clause retrieval and a deterministic, fixture-only comprehension rubric."""
import re
import unicodedata
from collections import Counter
from decimal import Decimal

LANGS = ('en-IN', 'te-IN', 'hi-IN')
DEMO = [
    ('Loan amount', 'The lender advances ₹2,00,000 to the borrower.', 'You borrow ₹2,00,000.', 'మీరు రెండు లక్షల రూపాయలు అప్పుగా తీసుకుంటారు.', 'आप दो लाख रुपये उधार लेते हैं।'),
    ('Interest and duration', 'The annual interest rate is 14%. The repayment period is 24 months.', 'The rate is 14% per year and the loan lasts 24 months.', 'వార్షిక వడ్డీ 14 శాతం. రుణ కాలం 24 నెలలు.', 'सालाना ब्याज 14 प्रतिशत है और अवधि 24 महीने है।'),
    ('Processing fee', 'A one-time processing fee of ₹4,000 applies.', 'There is a one-time ₹4,000 processing fee.', 'ఒక్కసారి నాలుగు వేల రూపాయల ప్రాసెసింగ్ ఫీజు చెల్లించాలి.', 'चार हजार रुपये का प्रोसेसिंग शुल्क एक बार देना है।'),
    ('Monthly installment', 'The monthly installment (EMI) is ₹9,603, due on the 5th of each month.', 'Pay ₹9,603 by the 5th of every month.', 'ప్రతి నెల ఐదో తేదీలోపు తొమ్మిది వేల ఆరు వందల మూడు రూపాయలు చెల్లించాలి.', 'हर महीने की 5 तारीख तक 9,603 रुपये चुकाने हैं।'),
    ('Missed payments', 'A late charge of ₹500 applies for each missed monthly installment.', 'Each missed installment adds a ₹500 charge.', 'చెల్లించని ప్రతి నెల వాయిదాకు ఐదు వందల రూపాయల అదనపు రుసుము ఉంటుంది.', 'हर छूटी हुई किस्त पर पाँच सौ रुपये का अतिरिक्त शुल्क है।'),
    ('Credit history', 'Missed installments may be reported and may affect the borrower’s credit history.', 'Missed payments may affect your credit history.', 'వాయిదాలు చెల్లించకపోతే మీ క్రెడిట్ చరిత్రపై ప్రభావం పడవచ్చు.', 'किस्त छूटने से आपके क्रेडिट इतिहास पर असर पड़ सकता है।'),
    ('Early closure', 'A charge of 2% of the outstanding principal applies to early closure.', 'Closing early costs 2% of the principal you still owe.', 'ముందుగానే రుణం ముగిస్తే ఇంకా బాకీ ఉన్న అసలుపై 2 శాతం రుసుము ఉంటుంది.', 'समय से पहले ऋण बंद करने पर बाकी मूलधन का 2 प्रतिशत शुल्क है।'),
]
TAGS = [
 'loan amount borrow principal మొత్తం అప్పు అప్పుగా రుణం राशि उधार रकम',
 'interest duration annual rate months term vaddi వడ్డీ కాలం నెలలు ब्याज अवधि साल',
 'processing fees fee upfront processing-fee ఫీజు ప్రాసెసింగ్ प्रोसेसिंग',
 'emi installment due date monthly deadline వాయిదా తేదీ చెల్లించాలి किस्त तारीख मासिक',
 'miss missed late penalty charge overdue fine delay ayithe entha రుసుము ఆలస్యం జరిమానా चूकी छूटी लेट जुर्माना शुल्क',
 'credit history score credit-score క్రెడిట్ చరిత్ర स्कोर क्रेडिट',
 'early closure prepayment foreclosure close ముందుగా ముగిస్తే बंद पूर्व',
]
UI = {
'en-IN': {
'unknown':'I couldn’t find this in the document. Ask the issuer to confirm rather than assuming.',
'extract':'Here are the closest passages I found. They are excerpts, not a translation or a recommendation.',
'ask':'If you miss {n} monthly installment(s), how much is the extra late fee alone? Do not include the installments.',
'good':'That matches the late fee in Clause 5: {n} × ₹500 = ₹{fee}.',
'wrong':'The agreement charges ₹500 for each missed installment. For {n}, the extra fee is ₹{fee}. The installment itself is separate. Let’s try a different example.',
'unclear':'I couldn’t tell what amount you meant. Give just the extra late fee, or skip this question.',
'manual':'In your own words, what does this passage say you need to do or what could happen? Compare your answer with the original text.',
},
'te-IN': {
'unknown':'ఈ విషయం పత్రంలో కనిపించలేదు. ఊహించకుండా పత్రం ఇచ్చినవారిని అడగండి.',
'extract':'పత్రంలో దీనికి దగ్గరగా ఉన్న భాగాలు ఇవి. ఇవి అనువాదం లేదా సలహా కాదు.',
'ask':'{n} నెలల వాయిదాలు చెల్లించకపోతే, అదనపు ఆలస్య రుసుము మాత్రమే ఎంత? వాయిదా మొత్తాన్ని కలపవద్దు.',
'good':'సరైన రుసుము. ఐదో నిబంధన ప్రకారం {n} × 500 రూపాయలు = {fee} రూపాయలు.',
'wrong':'చెల్లించని ప్రతి వాయిదాకు 500 రూపాయల రుసుము ఉంటుంది. {n} వాయిదాలకు అదనపు రుసుము {fee} రూపాయలు. వాయిదా మొత్తం వేరు. మరో ఉదాహరణ చూద్దాం.',
'unclear':'మీరు చెప్పిన మొత్తం స్పష్టంగా లేదు. అదనపు రుసుము మాత్రమే చెప్పండి లేదా ఈ ప్రశ్నను దాటవేయండి.',
'manual':'ఈ భాగం ప్రకారం మీరు ఏం చేయాలి లేదా ఏం జరగవచ్చు? మీ మాటల్లో చెప్పి అసలు పత్రంతో పోల్చండి.',
},
'hi-IN': {
'unknown':'यह बात दस्तावेज़ में नहीं मिली। अनुमान लगाने के बजाय जारीकर्ता से पूछें।',
'extract':'ये दस्तावेज़ के सबसे प्रासंगिक अंश हैं। ये अनुवाद या सलाह नहीं हैं।',
'ask':'अगर आपकी {n} मासिक किस्तें छूट जाएँ तो सिर्फ अतिरिक्त विलंब शुल्क कितना होगा? किस्त की रकम शामिल न करें।',
'good':'सही। धारा 5 के अनुसार {n} × 500 रुपये = {fee} रुपये।',
'wrong':'प्रत्येक छूटी हुई किस्त पर 500 रुपये का शुल्क है। {n} किस्तों के लिए अतिरिक्त शुल्क {fee} रुपये है। किस्त की रकम अलग है। अब दूसरा उदाहरण देखते हैं।',
'unclear':'रकम स्पष्ट नहीं थी। केवल अतिरिक्त शुल्क बताएँ, या यह प्रश्न छोड़ दें।',
'manual':'इस अंश के अनुसार आपको क्या करना है या क्या हो सकता है? अपने शब्दों में बताकर मूल अंश से मिलाएँ।',
}}
NUMBERS = {'one':1,'two':2,'three':3,'four':4,'five':5,'six':6,'ek':1,'do':2,'teen':3,'char':4,'paanch':5,'aaru':6,'okati':1,'rendu':2,'moodu':3,'nalugu':4,'aidu':5,'ఒక':1,'ఒక్క':1,'ఒకటి':1,'రెండు':2,'మూడు':3,'నాలుగు':4,'ఐదు':5,'ఆరు':6,'एक':1,'दो':2,'तीन':3,'चार':4,'पाँच':5,'पांच':5,'छह':6}
AMOUNTS = {
 0:['zero','nothing','no penalty','no extra','no charge','no fee','no late fee','free','సున్నా','ఏమీ లేదు','చెల్లించక్కర్లేదు','कुछ नहीं','कोई शुल्क नहीं','शून्य','kuch nahi','emi ledu'],
 500:['five hundred','five hundred rupees','paanch sau','aidu vandalu','ఐదు వందలు','ఐదు వందల రూపాయలు','','पाँच सौ','पांच सौ'],
 1000:['one thousand','a thousand','ek hazaar','veyi','వెయ్యి','ఒక వెయ్యి','एक हजार','एक हज़ार','हजार रुपये'],
 1500:['fifteen hundred','one thousand five hundred','padihenu vandalu','వెయ్యి ఐదు వందలు','పదిహేను వందలు','पंद्रह सौ','डेढ़ हजार','डेढ़ हज़ार'],
 2000:['two thousand','rendu velu','రెండు వేలు','రెండు వేల రూపాయలు','दो हजार','दो हज़ार'],
 2500:['twenty five hundred','two thousand five hundred','రెండు వేల ఐదు వందలు','ढाई हजार','ढाई हज़ार'],
 3000:['three thousand','moodu velu','మూడు వేలు','तीन हजार','तीन हज़ार'],
}
def words(text):
    # Keep vowel signs and combining marks in Indian scripts.
    text = unicodedata.normalize('NFKC', text).casefold()
    return [w for w in ''.join(c if unicodedata.category(c)[0] in 'LMN' else ' ' for c in text).split()]
STOP=set('the an a what is it how much can i does if my me should to this of for you in and or on about say tell when where with happens would will please does clause'.split())
def terms(s):return set(words(s))-STOP
def locale(value):return value if value in LANGS else LANGS[0]
def demo():
    return {'name':'Sample personal loan.pdf','demo':True,'source':'Fictional sample','clauses':[
        {'id':f'C{i+1}','label':f'Clause {i+1} · {row[0]}','page':1,'text':row[1],'ocr':False} for i,row in enumerate(DEMO)]}
def extract_sections(pages):
    clauses=[]
    for page, content, ocr in pages:
        content=content.replace('\r','').strip()
        paragraphs=re.split(r'\n\s*\n|\n(?=\s*(?:(?:clause|section|article)\s+\d|\d+[.)]\s+))',content,flags=re.I)
        for paragraph in paragraphs:
            text=re.sub(r'\s+',' ',paragraph).strip()
            while text and len(clauses)<180:
                cut=len(text) if len(text)<=900 else text.rfind(' ',0,900)
                if cut<=0:cut=900
                entry,text=text[:cut].strip(),text[cut:].strip()
                if not entry:continue
                pattern=re.match(r'(?:clause|section|article)\s+\d+(?:\.\d+)*',entry,re.I)
                cid=len(clauses)+1
                clauses.append({'id':f'C{cid}','label':pattern.group(0) if pattern else f'Passage {cid}','page':page,'text':entry,'ocr':ocr})
    return clauses
def retrieve(q,clauses,tags=None):
    query=terms(q)
    explicit=re.search(r'\bclause\s+(\d+)\b', q,re.I)
    if explicit:
        matches=[c for c in clauses if re.match(r'clause\s+'+explicit.group(1)+r'\b',c['label'],re.I)]
        if matches:return matches[:3]
    if not query:return []
    docs=[terms(c['label']+' '+c['text']+((' '+tags[i]) if tags else '')) for i,c in enumerate(clauses)]
    counts=Counter(x for s in docs for x in s)
    scores=[]
    for i, s in enumerate(docs):
        overlap=query&s
        score=sum(1/counts[t] for t in overlap)+(.75*len(query&terms(tags[i])) if tags else 0)
        if score>0:scores.append((score,i))
    scores.sort(key=lambda v:(-v[0],v[1]))
    return [clauses[i] for score,i in scores[:3] if score>=scores[0][0]*0.7]
def digits(text):
    return ''.join(str(unicodedata.decimal(c)) if c.isdecimal() else c for c in text)
def missed_count(q):
    tokens=words(digits(q))
    triggers={'miss','missed','skip','skipped','late','overdue','ఆలస్యం','చెల్లించకపోతే','చెల్లించకపోతేనే','छूटने','छूट','छूटी','छूटें','लेट'}
    if not set(tokens)&triggers:return None
    anchors={'miss','missed','skip','skipped','late','overdue','emi','emis','installment','installments','payments','payment','వాయిదాలు','వాయిదా','నెలలు','కిస్తీలు','किस्त','किस्तें','किस्तों','किश्त','किश्तें','महीने'}
    if not set(tokens)&anchors:return None
    for i,t in enumerate(tokens):
        n=int(t) if t.isascii() and t.isdigit() and len(t)<=2 else NUMBERS.get(t)
        if n and set(tokens[max(0,i-2):i+4])&anchors:return n
    return None
def demo_answer(q,lang):
    doc=demo(); u=UI[lang]; clauses=doc['clauses']
    choice=LANGS.index(lang)+2
    n=missed_count(q)
    if n is not None and 1<=n<=6:
        s=scenario(n,lang)
        return {'text':s['text'],'citations':[clauses[3],clauses[4]],'mode':'scenario','scenario':s}
    if n is not None:
        return {'text':{'en-IN':'The demo simulator supports 1 to 6 missed installments. It does not estimate what a lender would actually collect.','te-IN':'ఈ ఉదాహరణలో 1 నుంచి 6 వాయిదాల వరకు లెక్కించవచ్చు.','hi-IN':'इस उदाहरण में 1 से 6 छूटी किस्तों की गणना कर सकते हैं।'}[lang],'citations':[],'mode':'unknown'}
    if set(words(q)) & {'summary','overview','summarize','సారాంశం','सारांश'}:
        hits=clauses[:5]
    else:
        hits=retrieve(q,clauses,TAGS)
    if not hits:return {'text':u['unknown'],'citations':[],'mode':'unknown'}
    return {'text':' '.join(DEMO[int(c['id'][1:])-1][choice] for c in hits),'citations':hits,'mode':'demo'}
def scenario(n,lang):
    if type(n) is not int or not 1<=n<=6:raise ValueError('Choose 1 to 6 missed installments.')
    unpaid,fee=n*9603,n*500
    lines={
        'en-IN':'For {n} missed installments: ₹{unpaid:,} in unpaid installments and ₹{fee:,} in extra fees, or ₹{total:,} combined. Other interest or charges are not included.',
        'te-IN':'{n} వాయిదాలు చెల్లించకపోతే, వాయిదాల బాకీ {unpaid:,} రూపాయలు, అదనపు రుసుము {fee:,} రూపాయలు. కలిపి {total:,} రూపాయలు. ఇతర వడ్డీ లేదా రుసుములు ఇందులో లేవు.',
        'hi-IN':'{n} छूटी किस्तों पर बकाया किस्तें {unpaid:,} रुपये और अतिरिक्त शुल्क {fee:,} रुपये हैं। कुल {total:,} रुपये। इसमें अन्य ब्याज या शुल्क शामिल नहीं हैं।'}
    return {'n':n,'unpaid':unpaid,'fee':fee,'total':unpaid+fee,'text':lines[lang].format(n=n,fee=fee,unpaid=unpaid,total=unpaid+fee)}
def amount(answer):
    s=digits(answer).casefold()
    raw=re.findall(r'(?<![\w.\-−])\d+(?:,\d+)*(?:\.\d+)?(?!\w|\.\d)',s)
    if not raw and re.search(r'\d',s):return None
    ws=' '+' '.join(words(s))+' '
    # Multiple different amounts, hedging, contradictions and negation never pass.
    if any(' '+p+' ' in ws for p in ('maybe','or','around','approximately','not sure','i guess','not','isn t','don t','won t','shouldn t','never','without','बिना','వద్దు','or so','shayad','శాయద్','లేదా','शायद','या','नहीं लगता','కాదనుకుంటా','కాదు')):
        return None
    if re.search(r'[−\-]\s*[₹]?\s*\d|[%×]|\b(?:percent|lakh|crore|million|thousand)\b',s) and raw:return None
    if raw and any(' '+p+' ' in ws for p in ('no fee','no extra','no penalty','nothing','free','కాదు','नहीं')):return None
    candidates={Decimal(x.replace(',','')) for x in raw}
    phrases=sorted(((p,a) for a,ps in AMOUNTS.items() for p in ps),key=lambda x:len(x[0]),reverse=True)
    for phrase, value in phrases:
        fragment=' '+phrase+' '
        if fragment in ws:
            candidates.add(Decimal(value))
            ws=ws.replace(fragment,' ')
    return int(next(iter(candidates))) if len(candidates)==1 and next(iter(candidates))==int(next(iter(candidates))) else None
def grade(n, answer, lang):
    expected=scenario(n,lang)['fee']; reported=amount(answer)
    key='unclear' if reported is None else 'good' if reported==expected else 'wrong'
    next_n=(2 if n==1 else (3 if n==2 else 1)) if key=='wrong' else n
    return {'status':{'unclear':'unclear','good':'matched','wrong':'incorrect'}[key],
            'text':UI[lang][key].format(n=n,fee=f'{expected:,}'),'next':next_n,
            'prompt':UI[lang]['ask'].format(n=next_n),'citation':demo()['clauses'][4]}
