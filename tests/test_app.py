import io
import json
import shutil
import threading
import unittest
import urllib.request
import urllib.error
import wave
from pathlib import Path
from unittest.mock import patch
from http.server import ThreadingHTTPServer
from app import Handler, read_document, azure_stt, azure_tts, ocr_languages
from engine import amount, demo_answer, grade, scenario

ROOT=Path(__file__).resolve().parents[1]
class Engine(unittest.TestCase):
    def test_scenarios(self):
        for q,l in [('What if I miss three payments?','en-IN'),('మూడు వాయిదాలు చెల్లించకపోతే ఏమవుతుంది?', 'te-IN'),('तीन किस्तें छूटने पर क्या होगा?', 'hi-IN')]:
            with self.subTest(q=q):
                a=demo_answer(q,l)
                self.assertEqual(a['scenario']['total'],30309)
                self.assertEqual([c['id'] for c in a['citations']],['C4','C5'])
        self.assertRaises(ValueError,scenario,True,'en-IN')
    def test_amounts(self):
        for text,num in [('₹500.',500),('five hundred rupees.',500),('ఐదు వందల రూపాయలు',500),('पाँच सौ',500),('५০০',500),('Nothing',0),('₹1,000',1000),('one thousand five hundred',1500),
            ('Maybe ₹500',None),('₹500 or ₹1000',None),('I will not pay 500',None),('I don’t pay 500',None),('500.50',None),('-500',None),('500 lakh',None),('₹500%',None)]:
            with self.subTest(text=text):self.assertEqual(amount(text),num)
    def test_adaptive(self):
        a=grade(1,'nothing','en-IN')
        self.assertEqual((a['status'],a['next']),('incorrect',2))
        self.assertIn('2 monthly',a['prompt'])
        self.assertEqual(grade(2,'1000','en-IN')['status'],'matched')
        self.assertEqual(grade(2,'probably','en-IN')['status'],'unclear')
    def test_no_guess(self):
        self.assertEqual(demo_answer('what is the weather','en-IN')['mode'],'unknown')
    def test_cited_summary_and_late(self):
        self.assertEqual(len(demo_answer('overview','en-IN')['citations']),5)
        self.assertEqual(demo_answer('ఆలస్య రుసుము ఎంత?', 'te-IN')['citations'][0]['id'],'C5')
        self.assertEqual(demo_answer('लेट जुर्माना कितना है?', 'hi-IN')['citations'][0]['id'],'C5')
    def test_no_scenario_when_asking_due_date(self):
        self.assertNotEqual(demo_answer('Is my 24 month contract due on the 5th?', 'en-IN')['mode'],'scenario')
class Docs(unittest.TestCase):
    @unittest.skipUnless(shutil.which('pdftotext'),'Poppler not available')
    def test_multipage(self):
        result=read_document((ROOT/'examples/sample-loan.pdf').read_bytes(),'loan.pdf','en-IN',False)
        c=next(c for c in result['clauses'] if 'Late charge' in c['text'] or 'late charge' in c['text'])
        self.assertEqual(c['page'],2)
        self.assertEqual(c['label'],'Clause 5')
    @unittest.skipUnless('eng' in ocr_languages(),'Tesseract English data not available')
    def test_ocr(self):
        result=read_document((ROOT/'examples/sample-scan.png').read_bytes(),'scan.png','en-IN',True)
        self.assertTrue(result['clauses'][0]['ocr'])
        self.assertIn('9,000',' '.join(c['text'] for c in result['clauses']))
        self.assertTrue(result['notes'])
    def test_txt(self):
        r=read_document((ROOT/'examples/sample-employment.txt').read_bytes(),'../x.txt','en-IN',False)
        self.assertEqual(r['name'],'x.txt')
        self.assertTrue(any(c['label']=='Clause 3' for c in r['clauses']))
class Voice(unittest.TestCase):
    @patch('app.az_config',return_value=('testregion','testkey'))
    @patch('app.external')
    def test_wav_adapter(self,external,_):
        b=io.BytesIO()
        with wave.open(b,'wb') as w:w.setparams((1,2,16000,0,'NONE',''));w.writeframes(b'\x00'*6400)
        external.return_value=b'{"RecognitionStatus":"Success","DisplayText":"Five hundred."}'
        self.assertEqual(azure_stt(b.getvalue(),'te-IN')['text'],'Five hundred.')
        self.assertIn('language=te-IN',external.call_args.args[0])
        external.assert_called_once()
    @patch('app.az_config',return_value=('testregion','testkey'))
    @patch('app.external')
    def test_tts_adapter(self,external,_):
        external.return_value=b'fake audio response'
        self.assertEqual(azure_tts('Test <text> & it','hi-IN'),b'fake audio response')
        self.assertIn(b'&lt;text&gt; &amp; it',external.call_args.args[1])
        self.assertIn(b'hi-IN-SwaraNeural',external.call_args.args[1])
class HTTP(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.s=ThreadingHTTPServer(('127.0.0.1',0),Handler)
        threading.Thread(target=cls.s.serve_forever,daemon=True).start()
        cls.base='http://127.0.0.1:'+str(cls.s.server_port)
    @classmethod
    def tearDownClass(cls):cls.s.shutdown();cls.s.server_close()
    def request(self,path,data=None,headers=None):
        req=urllib.request.Request(self.base+path,data,headers or {})
        return urllib.request.urlopen(req)
    def post(self,path,obj):
        with self.request(path,json.dumps(obj).encode(),{'Content-Type':'application/json'}) as r:return json.load(r)
    def test_page(self):
        with self.request('/') as r:
            self.assertIn(b'ConsentBridge AI',r.read())
            self.assertIn('frame-ancestors',r.headers['Content-Security-Policy'])
    def test_flow(self):
        data=(ROOT/'examples/sample-employment.txt').read_bytes()
        with self.request('/api/upload',data,{'X-Filename':'employment.txt'}) as r:doc=json.load(r)
        ans=self.post('/api/ask',{'q':'What is the notice period?','clauses':doc['clauses']})
        self.assertEqual(ans['citations'][0]['label'],'Clause 3')
        self.assertEqual(self.post('/api/grade',{'n':1,'answer':'₹500.'})['status'],'matched')
    def test_block_cross_origin(self):
        with self.assertRaises(urllib.error.HTTPError) as ctx:
            self.request('/api/ask',b'{}',{'Content-Type':'application/json','Origin':'https://different.invalid'})
        self.assertEqual(ctx.exception.code,403)

if __name__=='__main__': unittest.main()
