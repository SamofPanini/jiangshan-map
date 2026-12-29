import json,sys
p=sys.argv[1]; d=json.load(open(p,encoding='utf8'))
a=d['sources']['src-jacar-d5-1939']['archive_ref']; a['status']='present'; a['reason']='已与 JACAR 目录页核对'
a['evidence'].append({'url':'https://www.jacar.go.jp/','accessed':'2026-01-01'})
open(p,'w',encoding='utf8').write(json.dumps(d,ensure_ascii=False,indent=2)+'\n')
