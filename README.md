# NER Demo — Named Entity Recognition

Azərbaycan dilində adlı varlıqların tanınması üçün interaktiv iş vərəqi. Flask serveri OpenAI Responses API ilə mətni analiz edir. Əl ilə işarələmə, Regex, müqayisə və işarələnmiş hissələrin gizlədilməsi brauzerdə işləyir.

Açar brauzerə göndərilmir. O, yalnız serverdə, `.env` faylında saxlanılır.

## Etiketlər

Model yalnız bu 8 etiketi istifadə edir:

- `PERSON` — insan adı
- `ORG` — şirkət, təşkilat, klub, dövlət qurumu
- `LOCATION` — şəhər, ölkə, stadion, coğrafi yer
- `DATE` — tarix, il, rüb, müddət
- `MONEY` — pul məbləği
- `PERCENT` — faiz
- `EVENT` — tədbir, turnir, forum, liqa, konfrans
- `PRODUCT` — məhsul və ya xidmət

## Quraşdırma

Python 3 lazımdır.

```bash
cd /Users/amilabbasov/Developer/GitHub/ner-ders
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp -n .env.example .env
```

## OpenAI açarını əlavə etmək

1. [https://platform.openai.com/api-keys](https://platform.openai.com/api-keys) ünvanından açar götürün.
2. `/Users/amilabbasov/Developer/GitHub/ner-ders/.env` faylını açın.
3. `OPENAI_API_KEY=sk-your-key-here` sətirindəki placeholder-i öz açarınızla əvəz edin.
4. `OPENAI_MODEL=gpt-6-luna` sətirini olduğu kimi saxlayın.
5. Server işləyirsə, dayandırıb yenidən başladın.

Nümunə:

```env
OPENAI_API_KEY=sk-...
OPENAI_MODEL=gpt-6-luna
```

`.env` faylı git-ə düşməməlidir.

## Serveri işə salmaq

```bash
cd /Users/amilabbasov/Developer/GitHub/ner-ders
source .venv/bin/activate
python app.py
```

Brauzerdə açın: [http://127.0.0.1:5050](http://127.0.0.1:5050)

Serverin işlədiyini yoxlamaq üçün: [http://127.0.0.1:5050/api/health](http://127.0.0.1:5050/api/health)

## Dərsdə necə göstərmək olar

1. **Analiz** → **Xəbər** → **Entity-ləri tap**. Etiketə basaraq nəticəni süzün. Cədvəldə ifadəni seçib mətndə yerini göstərin. `[start, end)` sıfırdan başlayan Unicode mövqeləridir; son indeks daxil deyil. İnternet olmayanda **Xəbər** üçün **Saxlanmış nəticə** əvvəlki cavabı göstərir, yeni sorğu göndərmir.
2. **Özünü sına** bölməsində mətndən ifadə seçib etiketə basın. İşarəni silmək üçün rəngli ifadəyə basın. **AI ilə müqayisə et** eyni sərhəd və etiketləri, fərqli etiketləri, yalnız bir tərəfin seçdiklərini göstərir. Bu, model ilə uyğunluqdur, düzgünlük balı deyil. Mətn dəyişəndə işarələr sıfırlanır.
3. **Eksperiment** → **Test mətni** → **AI ilə sına**. “Araz” əvvəl şəxs, sonra çay adıdır. Eyni beş cümləni Regex və model analiz edir. Modelə yalnız mətn göndərilir, əl ilə hazırlanmış cavablar yox. **Öz mətnim** seçimi də iki yanaşmanı müqayisə edir, amma etalon olmadığı üçün bal göstərmir.
4. **Anonimləşdir** bölməsində **AI ilə gizlət** tapılmış ifadələri `[PERSON]`, `[ORG]` və s. ilə əvəz edir. **Özünü sına** bölməsində əl ilə etiket vermisinizsə, **Öz işarələrimlə gizlət** heç bir API sorğusu göndərmir. Hər iki halda nəticəni yoxlayın: seçilməmiş məlumatlar görünür. Bu, tam anonimliyə zəmanət vermir.

AI ilə ilk analiz zamanı orijinal mətn OpenAI-yə gedir. Həqiqi məxfi məlumat daxil etməyin. Eyni mətni müqayisə edəndə və ya gizlədəndə səhifə mövcud AI cavabını təkrar istifadə edir. Təqdimat üçün **Tam ekran** düyməsinə basın, çıxmaq üçün `Esc` istifadə edin.

## Ölçmə və test

`static/ner.mjs` faylında test mətni, 10 əl etiketi, Regex qaydaları və hesablama funksiyaları var. Etiket və hər iki sərhəd dəqiq uyğun gələndə TP, artıq proqnoz FP, tapılmayan etalon FN sayılır. Səhv etiket həm FP, həm FN verir. Bütün etiketlər üzrə saylar toplanır:

- Precision = TP / (TP + FP)
- Recall = TP / (TP + FN)
- F1 = 2TP / (2TP + FP + FN)

Məxrəc sıfırdırsa, nəticə “—” kimi göstərilir. Regex yalnız tarix, məbləğ və faiz üçün məhdud qaydalardan istifadə edir. Bu kiçik sınaq ümumi dil keyfiyyətini ölçmür.

Hesablamaları API açarı olmadan yoxlamaq üçün Node.js 22 ilə `node --test tests/ner.test.mjs` işlədin. Saytı işə salmaq üçün Node.js lazım deyil.
