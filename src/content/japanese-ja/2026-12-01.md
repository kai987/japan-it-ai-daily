---
title: 日本語学習｜2026年12月1日
date: '2026-12-01'
description: CI、クラウドの復旧試験とsandboxの原文で、考え、比較、準備を表す語を確認します。
topics:
- AI支援開発
- クラウド基盤
- クラウド基盤
- アクセス制御
- モバイルテスト
levels:
- N2
- N1
- N5/N4
- IT/AI
vocabularyCount: 5
grammarCount: 0
vocabulary:
- term: 思いつく
  reading: おもいつく
  level: N2
  partOfSpeech: 五段他動詞
  collocations:
  - 解決策を思いつく
  - 後から思いつく
  exampleJa: 計測結果を見て、テスト前の重複したビルドを減らす方法を思いつきました。
  meaning: 考えや方法がふと頭に浮かぶ。
  note: 人間が考えても手間のため実行を後回しにした案を指します。
  exampleMeaning: 計測結果を見たとき、重複するビルドを減らせる方法が浮かびました。
  nuance: 「着想」は考えの出発点を名詞で指すことが多く、「思いつく」は考えが浮かぶ瞬間を動詞で自然に表します。
- term: 比率
  reading: ひりつ
  level: N1
  partOfSpeech: 名詞
  collocations:
  - 費用の比率
  - 比率を求める
  exampleJa: 改修前の費用を分母にして、今月の費用の比率を求めました。
  meaning: ある数量を別の数量で割り、両者の関係を示した数。
  note: 改善前後のCI費用を比べる図に使われています。
  exampleMeaning: 以前の費用に対して今月の費用がどれだけかを計算しました。
  nuance: 「占める」は全体に対する一部を述べる動詞です。「比率」は前月と今月など、全体と一部でない二つの数量も比べられます。
- term: 規模
  reading: きぼ
  level: N1
  partOfSpeech: 名詞
  collocations:
  - 事業の規模
  - 規模が小さい
  exampleJa: サービスの規模が大きくなる前に、別地域でも同じ容量を用意できるかを調べました。
  meaning: 組織や出来事がどれほどの範囲・大きさを持つか。
  note: 大きな範囲に影響する災害を「大規模災害」と表します。
  exampleMeaning: サービスが大きくなる前に、別地域で同じ容量を確保できるか調べました。
  nuance: 「膨大」は量が非常に多いことを強調します。「規模」は大小を問わず、全体の大きさや広がりを示します。
- term: 極端
  reading: きょくたん
  level: N1
  partOfSpeech: 名詞・形容動詞
  collocations:
  - 極端な例
  - 極端に少ない
  exampleJa: 極端に書き込みが集中したとき、最後の同期からの遅れがどう変わるかを調べます。
  meaning: 一般的な範囲から大きく離れ、一方に寄っていること。
  note: 通常の障害と区別して、事業者管理の切替が検討されるような甚大な状況を表します。
  exampleMeaning: 書き込みが普段より大きく偏ったとき、同期の遅れの変化を調べます。
  nuance: 「過度」は許容できる量を超えたことに重心があります。「極端」は、少なすぎる場合など分布の端の状態にも使えます。
- term: 用意
  reading: ようい
  level: N5/N4
  partOfSpeech: 名詞・サ変
  collocations:
  - 検証環境を用意する
  - 必要なものを用意する
  exampleJa: 本番の設定を使わずに試せるよう、二人分の検証用アカウントを用意しました。
  meaning: 必要な物や状態をあらかじめ使えるようにすること。
  note: 開発者が個別に使えるsandboxを設ける場面です。
  exampleMeaning: 本番設定を使わないために、試験に使うアカウントを二人分準備しました。
  nuance: 「備える」は将来の可能性に向けて対策する意味もあります。「用意」は、すぐ使う具体的な物や環境をそろえる場面で自然です。
grammar: []
mustRememberWords:
- 思いつく
- 比率
- 規模
- 極端
- 用意
mustRememberGrammar: []
grammarSelectionNote: 原文に出た「の場合」「とは限らない」「ために」などは既習の形と機能が重なります。全履歴と照合して新規の重複しない用法を確認できなかったため、今回は新規0項目とし、本文に現れた既習表現を復習します。
technicalTerms:
- term: gotesplit AST discovery
  japanese: ASTを使ったテスト候補収集
  meaning: Goの構文からテスト名を集める方式。
  context: ジョブごとの収集時コンパイルを省く選択肢です。
- term: CronJob Block
  japanese: 定期実行ブロック
  meaning: ローカルとAWSで定期実行の記述を共有する部品。
  context: AWS sandboxではEventBridge SchedulerがLambdaを呼びます。
- term: RA-GRS
  japanese: 読み取りアクセス付き地理冗長ストレージ
  meaning: 複製先から読み取れるAzure Storageの方式。
  context: 接続先の副エンドポイントをアプリ側でも扱います。
- term: DevOps Agent access profile
  japanese: DevOps Agentアクセスプロファイル
  meaning: IdCの対象ユーザーやグループにロールを選ぶ設定。
  context: 上位の有効ロールを選び、アプリの権限上限も適用されます。
- term: appium:isHeadless
  japanese: Appiumのヘッドレス指定
  meaning: 自動化セッションで画面UIを必要としない能力指定。
  context: Device Farmの文書では仮想iOSで有効にします。
---
