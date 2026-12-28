import json,sys
p=sys.argv[1]; d=json.load(open(p,encoding='utf8'))
a=d['sources']['src-jacar-d5-1939']['archive_ref']; a['status']='present'; a['reason']='已核'
a['evidence'].append({'path':'docs/sam/audit/P0b-6_jacar_catalog.md','anchor':'日期有 昭和十四年十月七日 等'})
open(p,'w',encoding='utf8').write(json.dumps(d,ensure_ascii=False,indent=2)+'\n')
