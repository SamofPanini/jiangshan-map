import json,sys
p=sys.argv[1]; d=json.load(open(p,encoding='utf8'))
a=d['sources']['src-jacar-d5-1939']['document_date']; a['status']='present'; a['reason']='取第一候选'
a['value']=a['candidates'][0]['value']; a['evidence']=a['candidates'][0]['evidence']; del a['candidates']
open(p,'w',encoding='utf8').write(json.dumps(d,ensure_ascii=False,indent=2)+'\n')
