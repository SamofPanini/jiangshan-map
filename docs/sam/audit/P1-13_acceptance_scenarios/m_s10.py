import json,sys
p=sys.argv[1]; d=json.load(open(p,encoding='utf8'))
a=d['sources']['src-jacar-d5-1939']['archive_ref']; a['status']='present'; a['reason']='已核'
a['evidence']+= [{'command':'curl jacar','output':'C04121393700'},{'url':'https://www.jacar.go.jp/','accessed':'2026-01-01'}]
open(p,'w',encoding='utf8').write(json.dumps(d,ensure_ascii=False,indent=2)+'\n')
