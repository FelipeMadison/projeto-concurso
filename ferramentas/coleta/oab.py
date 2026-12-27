"""Converte o acervo aberto da OAB no pacote do aplicativo.
Uso: python -I oab.py <arquivo.parquet> <saida.json> [--medir]     (precisa de pyarrow e scikit-learn)
Fonte: huggingface.co/datasets/russ7/oab_exams_2011_2025_combined, revisao 4cbef310d89c457c5a67985a3d3755bfb54752d3, licenca MIT na ficha.
A materia vem do acervo ate 2014. Depois disso falta ou nao e confiavel, e e estimada pelo texto e pela ordem fixa da prova (--medir mostra o acerto).
"""
import sys,json,re,unicodedata as U,collections as C,numpy as np
import pyarrow.parquet as pq
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
r=pq.read_table(sys.argv[1]).to_pylist(); u=sorted({x['id']:x for x in r}.values(),key=lambda x:(x['exam_id'],x['question_number']))
EN={'ETHICS':'Etica','CIVIL':'Civil','CONSTITUTIONAL':'Const','CIVIL-PROCEDURE':'PCivil','ADMINISTRATIVE':'Adm','LABOUR':'Trab','CRIMINAL':'Penal','CRIMINAL-PROCEDURE':'PPenal','LABOUR-PROCEDURE':'PTrab','TAXES':'Trib','BUSINESS':'Emp','HUMAN-RIGHTS':'DH','CONSUMER':'CDC','CHILDREN':'ECA','INTERNATIONAL':'Int','ENVIRONMENTAL':'Amb','PHILOSOPHY':'Fil','PHILOSHOPY':'Fil'}
ORD=['Etica','Fil','Const','DH','Int','Trib','Adm','Amb','Civil','ECA','CDC','Emp','PCivil','Penal','PPenal','Trab','PTrab']
T=lambda x:x['question']+' '+' '.join(x['choices']['text'])
def mod(l):
  m=make_pipeline(TfidfVectorizer(strip_accents='unicode',sublinear_tf=True,ngram_range=(1,2),min_df=2),LogisticRegression(C=20,max_iter=1000,class_weight='balanced')); m.fit([T(x) for x in l],[EN[x['question_type']] for x in l]); return m
def ordem(P,cl):
  P=np.log(P[:,[cl.index(o) for o in ORD]]+1e-6); n,k=P.shape; D=np.full((n,k),-1e9); B=np.zeros((n,k),int); D[0]=P[0]-np.arange(k)*3
  for i in range(1,n):
    for j in range(k):
      b=max(range(j+1),key=lambda a:D[i-1,a]-3*max(0,j-a-1)); D[i,j]=D[i-1,b]-3*max(0,j-b-1)+P[i,j]; B[i,j]=b
  j=int(D[-1].argmax()); s=[j]
  for i in range(n-1,0,-1): j=B[i,j]; s.append(j)
  return [ORD[j] for j in s[::-1]]
rot=[x for x in u if x['question_type'] in EN]; ex=sorted({x['exam_id'] for x in rot}); tot=C.Counter(x['exam_id'] for x in rot)
if "--medir" in sys.argv:
  t=h=v=0
  for e in [e for e in ex if '2012-07'<=e<='2014-14' and tot[e]>70]:
    m=mod([x for x in rot if x['exam_id']!=e]); te=[x for x in rot if x['exam_id']==e]; P=m.predict_proba([T(x) for x in te]); cl=list(m.classes_); a=[EN[x['question_type']] for x in te]
    s=ordem(P,cl); p=[cl[i] for i in P.argmax(1)]; t+=len(te); h+=sum(i==j for i,j in zip(p,a)); v+=sum(i==j for i,j in zip(s,a)); print(e,len(te),'texto',round(sum(i==j for i,j in zip(p,a))/len(te),3),'texto+ordem',round(sum(i==j for i,j in zip(s,a))/len(te),3))
  print('TOTAL',round(h/t,3),round(v/t,3))

NOME={'Etica':'Ética Profissional','Civil':'Direito Civil','Const':'Direito Constitucional','PCivil':'Direito Processual Civil','Adm':'Direito Administrativo','Trab':'Direito do Trabalho','Penal':'Direito Penal','PPenal':'Direito Processual Penal','PTrab':'Direito Processual do Trabalho','Trib':'Direito Tributário','Emp':'Direito Empresarial','DH':'Direitos Humanos','CDC':'Direito do Consumidor','ECA':'Direito da Criança e do Adolescente','Int':'Direito Internacional','Amb':'Direito Ambiental','Fil':'Filosofia do Direito'}
m=mod(rot); cl=list(m.classes_); mat={x['id']:NOME[EN[x['question_type']]] for x in rot}; branco=0
for e in sorted({x['exam_id'] for x in u if x['question_type'] not in EN}):
  te=[x for x in u if x['exam_id']==e and x['question_type'] not in EN]; P=m.predict_proba([T(x) for x in te])
  for x,o,q in zip(te,ordem(P,cl),P):
    if q[cl.index(o)]>=0.05: mat[x['id']]=NOME[o]
    else: branco+=1
pl=lambda t:re.sub(r'[^a-z0-9]','',U.normalize('NFD',t.lower()).encode('ascii','ignore').decode())
def arruma(t): return re.sub(r'[ \t]+',' ',re.sub('\ufffd\\??','”',U.normalize('NFC',t)).replace('\r','')).strip()
def sem_opcoes(q,alt):
  for a in re.finditer(r'\(?A\s?\)',q):
    if pl(q[a.end():]).startswith(pl(alt[0])[:25]) and pl(alt[3])[-25:] in pl(q[a.end():]): return q[:a.start()].strip()
  return q
def embutidas(q): # quatro alternativas dentro do enunciado, que nao sao as do campo proprio: valem as do enunciado
  m=re.search(r'^(.*?)\(A\)\s(.+?)\(B\)\s(.+?)\(C\)\s(.+?)\(D\)\s(.+)$',q,re.S); return m and [g.strip() for g in m.groups()]
ROM=lambda n:''.join(['','X','XX','XXX'][n//10:n//10+1])+['','I','II','III','IV','V','VI','VII','VIII','IX'][n%10]
def nome(e):
  ano,n=e.split('-'); k=int(re.sub(r'\D','',n))
  if ano=='2010' or (ano>='2018' and k<=3): return f'OAB 1ª fase - {ano}.{k}'+(' (transcrição, pode ter erros)' if ano>='2018' else '')
  return f'OAB 1ª fase - {ROM(k)} Exame de Ordem'+(' (segunda aplicação)' if n.endswith('a') else '')
fora=C.Counter(); vistas=set(); provas=C.OrderedDict()
for x in u:
  if x['exam_id']=='2018-01': fora['mesma prova do XXV Exame, em versão pior']+=1; continue
  alt=[arruma(t) for t in x['choices']['text']]
  if len(alt)!=4 or any(not a for a in alt): fora['sem as quatro alternativas']+=1; continue
  if len({pl(a) or a for a in alt})<4: fora['alternativas repetidas']+=1; continue
  q=sem_opcoes(arruma(x['question']),alt); b=embutidas(q)
  if b: q,alt=b[0],b[1:]
  k=pl(q)+'|'.join(sorted(map(pl,alt)))
  if k in vistas: fora['repetida em outra prova']+=1; continue
  vistas.add(k); e=x['exam_id']
  provas.setdefault(e,{'nome':nome(e),'banca':None if e=='2010-01' else 'FGV','ano':int(e[:4]),'orgao':'OAB','questoes':[]})['questoes'].append({'codigo':'OAB '+x['id'].replace('_','-'),'materia':mat.get(x['id']),'enunciado':q,'alternativas':alt,'gabarito':'ABCD'[x['answerKey']]})
saida={'fonte':'russ7/oab_exams_2011_2025_combined (Hugging Face), licença MIT','provas':[provas[e] for e in sorted(provas,key=lambda e:('transcri' not in provas[e]['nome'],e),reverse=True)]} # texto fiel antes da transcricao; em cada grupo, a mais nova primeiro
json.dump(saida,open(sys.argv[2],'w',encoding='utf-8',newline=''),ensure_ascii=False,separators=(',',':'))
print('linhas',len(r),'diferentes',len(u),'guardadas',sum(len(p['questoes']) for p in provas.values()),'provas',len(provas),'materia em branco',branco,'fora',dict(fora))
