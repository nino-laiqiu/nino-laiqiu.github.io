---
title: "Flink 笔记：SQL 手册与电商用户行为分析案例"
date: 2023-10-01T10:00:00+08:00
permalink: "2023/10/01/Flink-SQL-Manual-and-Cases"
categories: ["The Hadoop Ecosystem", "Learning Flink"]
tags: ["Flink", "SQL", "Streaming"]
summary: "Flink SQL 手册（动态表、DDL/DML、函数与 UDF）加上六个电商用户行为分析案例：热门商品、PV/UV、广告点击、恶意登录、订单超时与实时对账。"
---
这篇是 Flink 的两组笔记合在一起：前半部分是 SQL/Table API 的手册式整理，后半部分是电商用户行为分析的几个实战案例。原本是六篇分散的简书记录，合起来读更连贯，也方便按主题查。

Flink 的流处理概念多、API 变过快，隔一段时间回看容易忘；这里保留的是当时能跑通的写法和踩过的坑，不是官方文档的替代品。
# Flink SQL 手册（一）：动态表与 Table API

> 动态表怎么变成流、一个 SQL/Table 任务的代码骨架，以及 TableEnvironment 里那些容易混的表概念。

## 1. 动态表

SQL|流计算
--|:--:
表是有界数据集,计算过程中,一旦确认了就不会改变|流是无界数据集,数据持续产生,计算过程中,数据集持续在变化|
对批处理数据执行的查询结果可以访问完整的输入数据|流式查询在启动时无法访问所有数据,必须等待数据流入|
对有界数据集的计算最终会结束,得到计算结果|流式会持续收到数据,不断更新其计算结果,不会结束|

传统SQL比较成熟,且应用广泛,如果能够在流上使用SQL进行开发,那么会带来极大的便利,将SQL应用于流计算,需要将流和表两个差异比较大的概念进行融合.如果把有界数据集当成表,那么无界数据集就是一个随着时间变化持续写入数据的表.

## 2. ⼀个 SQL\Table API 任务的代码结构

```sql
public class tableDemo1 {

    public static void main(String[] args) {
        EnvironmentSettings setting  = EnvironmentSettings.newInstance()
                .inStreamingMode() //声明成流任务
                // .inBatchMode() // 声明成批任务
                .build();

        TableEnvironment tableEnv = TableEnvironment.create(setting);
        //创建一个输入表
        tableEnv.executeSql("CREATE TABLE input_table(user_name STRING ,url STRING, ts BIGINT) WITH ( 'connector' = 'filesystem', 'path' = 'src/main/resources/c.txt', 'format' = 'csv' )");
        ////创建一个输出表
        tableEnv.executeSql("CREATE TABLE output_table(user_name STRING ,url STRING) WITH ( 'connector' = 'filesystem', 'path' = 'output/2022-06-21', 'format' = 'csv' )");

        //使用TABLE-API
        Table table_API = tableEnv.from("input_table").where($("user_name").isEqual("小米")).select($("user_name"), $("url"));
        //使用SQL
        Table table_SQL = tableEnv.sqlQuery("SELECT user_name, url FROM input_table WHERE user_name = '小米' ");
        //将数据写入输出表中
        table_API.executeInsert("output_table");
        table_SQL.executeInsert("output_table");

    }
}
```

### SQL上下文:TableEnvironment

1. 在内部catalog中注册表,catalog可以理解为flink的metastore,类似Hive中的metastore对Hive的地位
2. 注册外部catalog
3. 执行SQL查询
4. 注册用户定义（标量，表或聚合）函数
5. 将DataStream或DataSet(废弃)转换为表
6. 持有对ExecutionEnvironment或StreamExecutionEnvironment的引用

### SQL中的表概念

一个表的全名(标识)会由三个部分组成:catalog 名称.数据库名称.表名称,如果catalog名称或者数据库名称没有指名,就会使用当前默认值default,下面这个SQL创建的table的全名就是default.nono.output_table
```sql
tableEnv.executeSql("CREATE TABLE nono.output_table(user_name STRING ,url STRING) WITH ( 'connector' = 'filesystem', 'path' = 'output/2022-06-21', 'format' = 'csv' )");
```

**表可以是常规的外部表,也可以是虚拟的视图**
1. 外部表:描述的是外部数据,例如是文件,消息队列等
2. 视图view:从已经存在的表中创建,视图一般是一个SQL逻辑的查询结果,对比到离线的hive SQL 中,在离线的场景中的view也都是从已经有的表中去创建

### 一个SQL查询案例

[聊聊flink 1.11 中的随机数据生成器-DataGen connector](https://cloud.tencent.com/developer/article/1697904)
```sql
public class tableDemo2 {

    public static void main(String[] args) {

        EnvironmentSettings setting  = EnvironmentSettings.newInstance()
                .inStreamingMode() //声明成流任务
                // .inBatchMode() // 声明成批任务
                .build();

        TableEnvironment tableEnv = TableEnvironment.create(setting);
        //创建随机mock数据源
        tableEnv.executeSql("CREATE TABLE sku_price_table( tag STRING ,sku_id INT ,price INT,ts AS localtimestamp, WATERMARK FOR ts AS ts ) " +
                                     " WITH( 'connector' = 'datagen',  " +
                                             " 'rows-per-second'='1',  " +
                                             " 'fields.sku_id.kind'='sequence', " +
                                             " 'fields.sku_id.start'='1'," +
                                             " 'fields.sku_id.end'='1000'," +
                                             " 'fields.tag.length'='1'," +
                                             " 'fields.price.min'='1'," +
                                             " 'fields.price.max'='1000')");

        //创建到kafka的输入表
        tableEnv.executeSql("CREATE TABLE sink_tag_agg_Table (" +
                " tag STRING, " +
                " count_tag BIGINT, " +
                " sum_tag BIGINT , " +
                " max_tag BIGINT, " +
                " PRIMARY KEY (`tag`) NOT ENFORCED" +
                ") WITH (" +
                " 'connector' = 'upsert-kafka', " +
                " 'topic' = 'topic05', " +
                " 'properties.bootstrap.servers' = '43.142.80.86:9093', " +
                " 'key.format' = 'json' ," +
                " 'value.format' = 'json'" +
                ")");

    tableEnv.executeSql("INSERT INTO  sink_tag_agg_Table SELECT tag, count(1) as count_tag, sum(price) as sum_tag,max(price) as max_tag FROM sku_price_table GROUP BY tag");
    }
}
```
**bug:Could not find any factory for identifier 'json' that implements**
缺少依赖,加入json依赖
```
        <dependency>
            <groupId>org.apache.flink</groupId>
            <artifactId>flink-json</artifactId>
            <version>${flink.version}</version>
        </dependency>
```

### SQL 与 DataStream API 的转换

SQL实现不了的功能DataStream API来实现喽,如下实现一个log告警功能
```sql
public class tableDemo3 {

    public static void main(String[] args) throws Exception {
        LocalStreamEnvironment env= StreamExecutionEnvironment.createLocalEnvironment();
        env.setParallelism(1);
        StreamTableEnvironment tableEnv = StreamTableEnvironment.create(env);
        //创建随机mock数据源
        tableEnv.executeSql("CREATE TABLE tag_money_table( tag STRING ,id INT ,money INT,ts AS CAST(CURRENT_TIMESTAMP AS timestamp_LTZ(3)), WATERMARK FOR ts AS ts - INTERVAL '1' SECOND) " +
                " WITH( 'connector' = 'datagen',  " +
                " 'rows-per-second'='1',  " +
                " 'fields.id.kind'='sequence', " +
                " 'fields.id.start'='1'," +
                " 'fields.id.end'='1000'," +
                " 'fields.tag.length'='1'," +
                " 'fields.money.min'='100'," +
                " 'fields.money.max'='10000')");

        //使用窗口TVF实现累计窗口
        Table sqlQuery = tableEnv.sqlQuery("SELECT UNIX_TIMESTAMP(CAST(window_start AS STRING)) * 1000 ,window_end , COUNT(DISTINCT id ) ,SUM(money) as money FROM TABLE(CUMULATE(TABLE tag_money_table ,DESCRIPTOR(ts) ,INTERVAL '5' SECOND ,INTERVAL '30' SECOND  )) GROUP BY window_start ,window_end ");
        //创建Logger对象
        Logger logger = LoggerFactory.getLogger(tableDemo3.class);
        //将表转换成流
        tableEnv.toDataStream(sqlQuery,Row.class).flatMap(new FlatMapFunction<Row, String>() {
            @Override
            public void flatMap(Row value, Collector<String> out) throws Exception {
               long l = Long.parseLong(String.valueOf(value.getField("money")));
                 if ( l >= 10000L){
                    logger.info("......告警.....");
                    logger.info("-------");
                 }

            out.collect(value.toString());
            }
        }).print();

        env.execute();
    }
}
```
要配置log4j.properties,把这个文件夹放在src/main/resources下

### 设置

```text
log4j.rootLogger = debug,stdout,D,E
```

### 输出信息到控制抬

```text
log4j.appender.stdout = org.apache.log4j.ConsoleAppender
log4j.appender.stdout.Target = System.out
log4j.appender.stdout.layout = org.apache.log4j.PatternLayout
log4j.appender.stdout.layout.ConversionPattern = [%-5p] %d{yyyy-MM-dd HH:mm:ss,SSS} method:%l%n%m%n
```

### 输出DEBUG 级别以上的日志到=/home/hao/Desktop/error.log

```text
log4j.appender.D = org.apache.log4j.DailyRollingFileAppender
log4j.appender.D.File = /home/hao/Desktop/error.log
log4j.appender.D.Append = true
log4j.appender.D.Threshold = DEBUG 
log4j.appender.D.layout = org.apache.log4j.PatternLayout
log4j.appender.D.layout.ConversionPattern = %-d{yyyy-MM-dd HH:mm:ss}  [ %t:%r ] - [ %p ]  %m%n
```

### 输出ERROR 级别以上的日志到=/home/hao/Desktop/error.log

```text
log4j.appender.E = org.apache.log4j.DailyRollingFileAppender
log4j.appender.E.File =/home/hao/Desktop/error.log
log4j.appender.E.Append = true
log4j.appender.E.Threshold = ERROR 
log4j.appender.E.layout = org.apache.log4j.PatternLayout
log4j.appender.E.layout.ConversionPattern = %-d{yyyy-MM-dd HH:mm:ss}  [ %t:%r ] - [ %p ]  %m%n
```

### 日期.时间类型

1. DATE:由年-月-日 组成的不带时区含义的日期函数类型,取值范围[0000-01-01 , 9999-12-31]
2. TIME,TIME(p):不带时区的时间数据类型，由 hour:minute:second[.fractional] 组成，精度达到纳秒，范围从 00:00:00.000000000 到 23:59:59.999999999。与 SQL 标准相比，不支持 leap seconds（23:59:60 和 23:59:61），语义上更接近于 java.time.LocalTime。没有提供带有时区的时间。其中 p 是秒的小数部分的位数（精度）。p 的值必须介于 0 和 9 之间（含边界值）。如果未指定精度，则 p 等于 0
3. TIMESTAMP,TIMESTAMP(p):不带时区的时间戳数据类型，由 year-month-day hour:minute:second[.fractional] 组成，精度达到纳秒，范围从 0000-01-01 00:00:00.000000000 到 9999-12-31 23:59:59.999999999。与 SQL 标准相比，不支持 leap seconds（23:59:60 和 23:59:61），语义上更接近于 java.time.LocalDateTime其中 p 是秒的小数部分的位数（精度）。p 的值必须介于 0 和 9 之间（含边界值）。如果未指定精度，则 p 等于 6。TIMESTAMP(p) WITHOUT TIME ZONE 等价于此类型
4. TIMESTAMP WITH TIME ZONE,TIMESTAMP(p) WITH TIME ZONE:带有时区的时间戳数据类型，由 year-month-day hour:minute:second[.fractional] zone 组成，精度达到纳秒，范围从 0000-01-01 00:00:00.000000000 +14:59 到 9999-12-31 23:59:59.999999999 -14:59 其中 p 是秒的小数部分的位数（精度）。p 的值必须介于 0 和 9 之间（含边界值）。如果未指定精度，则 p 等于 6
5. TIMESTAMP_LTZ、TIMESTAMP_LTZ(p)：由 年-月-日 ⼩时：分钟：秒[.⼩数秒] 时区 组成的 带时区含义 的时间类型，取值范围 [0000-01-01 00:00:00.000000000 +14:59, 9999-12-31 23:59:59.999999999 -14:59]。其中p代表小数秒的位数,取值范围是[0,9],如果不指定p,默认为6
6. INTERVAL YEAR TO MONTH:一组由 Year-Month Interval 组成的数据类型，其范围从 -9999-11 到 +9999-11，可以表达：
```
INTERVAL YEAR
INTERVAL YEAR(p)
INTERVAL YEAR(p) TO MONTH
INTERVAL MONTH
```
其中 p 是年数（年精度）的位数。p 的值必须介于 1 和 4 之间（含边界值）。如果未指定年精度，p 则等于 2。
时间间隔字面量|说明
--|:--:
INTERVAL '3' YEAR	|时间间隔为3年
INTERVAL '3' MONTH	|时间间隔为3个月
INTERVAL '3-4' YEAR TO MONTH	|时间间隔为3年4个月

7. INTERVAL DAY TO SECOND: 一组由 Day-Time Interval 组成的数据类型。时间间隔由 +days hours:minutes:seconds.fractional 组成，其范围从 -999999 23:59:59.999999999 到 +999999 23:59:59.999999999，可以表达：
```
INTERVAL DAY
INTERVAL DAY(p1)
INTERVAL DAY(p1) TO HOUR
INTERVAL DAY(p1) TO MINUTE
INTERVAL DAY(p1) TO SECOND(p2)
INTERVAL HOUR
INTERVAL HOUR TO MINUTE
INTERVAL HOUR TO SECOND(p2)
INTERVAL MINUTE
INTERVAL MINUTE TO SECOND(p2)
INTERVAL SECOND
INTERVAL SECOND(p2)
```
其中 p1 是天数（天精度）的位数，p2 是秒的小数部分的位数（小数精度）。p1 的值必须介于 1 和之间 6（含边界值），p2 的值必须介于 0 和之间 9（含边界值）。如果 p1 未指定值，则缺省等于 2，如果 p2 未指定值，则缺省等于 6。

时间间隔字面量	|说明
--|:--:
INTERVAL '3' DAY	|时间间隔为3天
INTERVAL '2' HOUR	|时间间隔为2小时
INTERVAL '25' MINUTE	|时间间隔为25分钟
INTERVAL '45' SECOND	|时间间隔为45秒
INTERVAL '3 02' DAY TO HOUR	|时间间隔为3天零2小时
INTERVAL '3 02:25' DAY TO MINUTE	|时间间隔为3天零2小时25分
INTERVAL '3 02:25:45' DAY TO SECOND	|时间间隔为3天零2小时25分45秒
INTERVAL '02:25' HOUR TO MINUTE	|时间间隔为2小时25分
INTERVAL '02:25:45' HOUR TO SECOND	|时间间隔为2小时25分45秒
INTERVAL '25:45' MINUTE TO SECOND	|时间间隔为25分45秒

## 3. 动态输出表转化为输出数据

数据库中表的DML行为有3种： INSERT、UPDATE、DELETE。动态表作为类似于数据库的表的概念，也支持这3种DML操作，但是有些不同

在Flink中，将动态表分为3种类型：
1）只有更新行为，只有一行或多行但被持续更新的表。
2）只有插入行为，没有UPDATE、DELETE更改的只插入表。
3）既有插入行为也有更新行为的表。

当将动态表转化为流或将其写入外部系统时，对动态表的更改（修改）需要被转换为流上的行为，这3种类型的动态表，对应于不同类型的数据流。Flink的Table API & SQL支持3种方式的动态表上的更改（修改）。Flink的Table API & SQL支持3种方式的动态表上的更改（修改）。

（1）. Append流
Append流只支持追加写入行为，即只支持INSERT行为的动态表，不支持Update、Delete等改变已存在数据的行为。
（2）. Retract流
Retract流包含两种类型消息：add消息和retract消息。动态表的更改行为对应的消息类型如下。
1）INSERT更改转换为流上的add消息。
2）DELETE更改转换为流上的retract消息。
3）UPDATE更改转换为两条消息，即对旧记录的retract消息和新记录的add消息。
![动态表转换为Retract流](/assets/img/Flink-Notes-1.webp)

（3）. Upsert流
Upsert流包含两种类型消息：update消息和delete消息。动态表转化为Upsert流必须有主键（可以是复合主键），具有主键的动态表的更改行为对应的消息类型如下。
1）INSERT、UPDATE转换为UPSERT消息。
2）DELETE转换为delete消息。
![动态表到Upsert流的转换](/assets/img/Flink-Notes-2.webp)

## 4. SQL中指定时间属性的两种方式

如果要满⾜ Flink SQL 时间窗⼝类的聚合操作，SQL 或 Table API 中的 数据源表 就需要提供时间属性（相当于我们把这个时间属性在 数据源表 上⾯进⾏声明），以及⽀持时间相关的操作。FlinkSQL为我们提供的两种指定时间戳的方式
1. CREATE TABLE DDL 创建表的时候指定
2. 可以在DataStream 中指定,在后续的DataStream转Table中使用

### Event Time

```sql
CREATE TABLE user_actions (
  user_name STRING,
  data STRING,
  user_action_time TIMESTAMP(3),
  -- declare user_action_time as event time attribute and use 5 seconds delayed watermark strategy
  WATERMARK FOR user_action_time AS user_action_time - INTERVAL '5' SECOND
) WITH (
  ...
);

SELECT TUMBLE_START(user_action_time, INTERVAL '10' MINUTE), COUNT(DISTINCT user_name)
FROM user_actions
GROUP BY TUMBLE(user_action_time, INTERVAL '10' MINUTE);

CREATE TABLE user_actions (
  user_name STRING,
  data STRING,
  ts BIGINT,
  time_ltz AS TO_TIMESTAMP_LTZ(ts, 3),
  -- declare time_ltz as event time attribute and use 5 seconds delayed watermark strategy
  WATERMARK FOR time_ltz AS time_ltz - INTERVAL '5' SECOND
) WITH (
  ...
);

SELECT TUMBLE_START(time_ltz, INTERVAL '10' MINUTE), COUNT(DISTINCT user_name)
FROM user_actions
GROUP BY TUMBLE(time_ltz, INTERVAL '10' MINUTE);
```
```sql
// Option 1:

// extract timestamp and assign watermarks based on knowledge of the stream
DataStream<Tuple2<String, String>> stream = inputStream.assignTimestampsAndWatermarks(...);

// declare an additional logical field as an event time attribute
Table table = tEnv.fromDataStream(stream, $("user_name"), $("data"), $("user_action_time").rowtime());

// Option 2:

// extract timestamp from first field, and assign watermarks based on knowledge of the stream
DataStream<Tuple3<Long, String, String>> stream = inputStream.assignTimestampsAndWatermarks(...);

// the first field has been used for timestamp extraction, and is no longer necessary
// replace first field with a logical event time attribute
Table table = tEnv.fromDataStream(stream, $("user_action_time").rowtime(), $("user_name"), $("data"));

// Usage:

WindowedTable windowedTable = table.window(Tumble
       .over(lit(10).minutes())
       .on($("user_action_time"))
       .as("userActionWindow"));
```

### Processing Time

```sql
CREATE TABLE user_actions (
  user_name STRING,
  data STRING,
  user_action_time AS PROCTIME() -- declare an additional field as a processing time attribute
) WITH (
  ...
);

SELECT TUMBLE_START(user_action_time, INTERVAL '10' MINUTE), COUNT(DISTINCT user_name)
FROM user_actions
GROUP BY TUMBLE(user_action_time, INTERVAL '10' MINUTE);
```
```
DataStream<Tuple2<String, String>> stream = ...;

// declare an additional logical field as a processing time attribute
Table table = tEnv.fromDataStream(stream, $("user_name"), $("data"), $("user_action_time").proctime());

WindowedTable windowedTable = table.window(
        Tumble.over(lit(10).minutes())
            .on($("user_action_time"))
            .as("userActionWindow"));
```
[Flink Table & SQL 时间属性](https://xie.infoq.cn/article/e0a800dc52f3657b48d57b15f)
[Time Attributes | Apache Flink](https://nightlies.apache.org/flink/flink-docs-release-1.13/docs/dev/table/concepts/time_attributes/)

# Flink SQL 手册（二）：DDL 与 DML

> 建表语句、Watermark、With 子句，以及 SELECT、WHERE 这些最常用的 DML 写法。

## 1. DDL:CREATE

### 建表语句

```sql
CREATE TABLE [catalog_name.][db_name.]table_name
  (
    { <column_definition> | <computed_column_definition> }[ , ...n]
    [ <watermark_definition> ]
  )
  [COMMENT table_comment]
  [PARTITIONED BY (partition_column_name1, partition_column_name2, ...)]
  WITH (key1=val1, key2=val2, ...)

<column_definition>:
  column_name column_type [COMMENT column_comment]

<computed_column_definition>:
  column_name AS computed_column_expression [COMMENT column_comment]

<watermark_definition>:
  WATERMARK FOR rowtime_column_name AS watermark_strategy_expression
```

### 表中的列

**1. 物理列**

物理列是数据库中所说的常规列.其定义了物理介质中存储的数据字段名称,类型,顺序.其他类型的列可以在物理列之间声明,但不会影响最终的物理列的读取
```sql
CREATE TABLE MyTable (
  MyField1 INT,
  MyField2 STRING,
  MyField3 BOOLEAN
) WITH (
  ...
)
```
**2. 元数据列**

元数据是SQL标准的扩展,允许访问数据本身具有的一些元数据。元数据列由 `METADATA` 关键字标识
```sql
CREATE TABLE MyTable (
  MyField1 INT,
  MyField2 STRING,
  MyField3 BOOLEAN
  -- 读取 kafka 本身自带的时间戳
  `et` TIMESTAMP_LTZ(3) METADATA FROM 'timestamp'
) WITH (
  'connector' = 'kafka'
  ...
);
```
如果自定义的列名称和 Connector 中定义 metadata 字段的名称一样的话，FROM xxx 子句是可以被省略的
```sql
CREATE TABLE MyTable (
  MyField1 INT,
  MyField2 STRING,
  MyField3 BOOLEAN
  -- 读取 kafka 本身自带的时间戳
 `timestamp` TIMESTAMP_LTZ(3) METADATA
) WITH (
  'connector' = 'kafka'
  ...
);
```
如果自定义列的数据类型和 Connector 中定义的 metadata 字段的数据类型不一致的话，程序运行时会自动 cast 强转。但是这要求两种数据类型是可以强转的

关于FlinkSQL的每种Connector都提供了哪些metadata字段,可以参考如下:
[Overview | Apache Flink](https://nightlies.apache.org/flink/flink-docs-release-1.13/docs/connectors/table/overview/)

默认情况下，Flink SQL planner 认为 metadata 列是可以 `读取` 也可以` 写入` 的。但是有些外部存储系统的元数据信息是只能用于读取，不能写入的。那么在往一个表写入的场景下，我们就可以使用 `VIRTUAL` 关键字来标识某个元数据列不写入到外部存储中（不持久化）。
```sql
CREATE TABLE MyTable (
  -- sink 时会写入
  `timestamp` BIGINT METADATA,
  -- sink 时不写入
  `offset` BIGINT METADATA VIRTUAL,
  `user_id` BIGINT,
  `name` STRING,
) WITH (
  'connector' = 'kafka'
  ...
);
```
**3. 计算列**
计算列其实就是在写建表的DDL时,可以拿已经有的一些列经过一些自定义的运算生成的新列,这些列本身时没有以物理形式存储到数据源的,计算列可以包含其他列,常量或者函数,但是不能写进一个子查询进去;如果只是简单的四则运算的话直接写在 DML 中就可以，但是计算列一般是用于定义时间属性的（因为在 SQL 任务中时间属性只能在 DDL 中定义，不能在 DML 语句中定义）。`和虚拟 metadata 列是类似的，计算列也是只能读不能写的`

### Watermark

具体 SQL 语法标准是 

WATERMARK FOR rowtime_column_name AS watermark_strategy_expression

rowtime_column_name：表的事件时间属性字段。该列必须是 TIMESTAMP(3)、TIMESTAMP_LTZ(3) 类，这个时间可以是一个计算列
watermark_strategy_expression：定义 Watermark 的生成策略。Watermark 的一般都是由 rowtime_column_name 列减掉一段固定时间间隔。SQL 中 Watermark 的生产策略是：当前 Watermark 大于上次发出的 Watermark 时发出当前 Watermark
Watermark 的发出频率：Watermark 发出一般是间隔一定时间的，Watermark 的发出间隔时间可以由 pipeline.auto-watermark-interval 进行配置

**Flink SQL 提供了几种 WATERMARK 生产策略：**
1. 有界无序：设置方式为 WATERMARK FOR rowtime_column AS rowtime_column - INTERVAL 'string' timeUnit
2. 严格升序：设置方式为 WATERMARK FOR rowtime_column AS rowtime_column
3. 递增：设置方式为 WATERMARK FOR rowtime_column AS rowtime_column - INTERVAL '0.001' SECOND

### Create Table With子句

Flink SQL 已经提供了一系列的内置 Connector，具体可见  [Overview | Apache Flink](https://nightlies.apache.org/flink/flink-docs-release-1.14/docs/connectors/table/overview/)

### Create Table Like 子句

[CREATE Statements | Apache Flink](https://nightlies.apache.org/flink/flink-docs-release-1.13/docs/dev/table/sql/create/#like)

```sql
REATE TABLE Orders (
    `user` BIGINT,
    product STRING,
    order_time TIMESTAMP(3)
) WITH ( 
    'connector' = 'kafka',
    'scan.startup.mode' = 'earliest-offset'
);

CREATE TABLE Orders_with_watermark (
    -- Add watermark definition
    WATERMARK FOR order_time AS order_time - INTERVAL '5' SECOND 
) WITH (
    -- Overwrite the startup-mode
    'scan.startup.mode' = 'latest-offset'
)
LIKE Orders;
```
上面这个语句的效果就等同于：
```sql
CREATE TABLE Orders_with_watermark (
    `user` BIGINT,
    product STRING,
    order_time TIMESTAMP(3),
    WATERMARK FOR order_time AS order_time - INTERVAL '5' SECOND 
) WITH (
    'connector' = 'kafka',
    'scan.startup.mode' = 'latest-offset'
);
```

## 2. DML：With

应用场景（支持 Batch\Streaming）：With 语句和离线 Hive SQL With 语句一样的

## 3. DML：SELECT & WHERE 子句

应用场景（支持 Batch\Streaming）：With 语句和离线 Hive SQL With 语句一样的
```sql
Table table = tableEnv.sqlQuery("SELECT a,b FROM (VALUES(1,1),(2,2)) as t (a,b)"); //自定义 Source 的数据
Table table = tableEnv.sqlQuery("SELECT a,UDF(b) FROM kafka_table"); //使用 UDF 做字段标准化处理
```

## 4. DML：SELECT DISTINCT 子句

对于实时任务，计算时的状态可能会无限增长

## 5. DML: 窗口聚合

1. 滚动窗口（TUMBLE）
2. 滑动窗口（HOP）
3. Session 窗口（SESSION）
4. 累计窗口（CUMULATE）

### Window TVF 支持 Grouping Sets、Rollup、Cube

## 6. DML：Group 聚合

### 窗口聚合和 Group by 聚合的差异在于：

1. 本质区别：窗口聚合是具有时间语义的，其本质是想实现窗口结束输出结果之后，后续有迟到的数据也不会对原有的结果发生更改了，即输出结果值是定值（不考虑 allowLateness）。而 Group by 聚合是没有时间语义的，不管数据迟到多长时间，只要数据来了，就把上一次的输出的结果数据撤回，然后把计算好的新的结果数据发出
2. 运行层面：窗口聚合是和 时间 绑定的，窗口聚合其中窗口的计算结果触发都是由时间（Watermark）推动的。Group by 聚合完全由数据推动触发计算，新来一条数据去根据这条数据进行计算出结果发出；由此可见两者的实现方式也大为不同

### Group 聚合支持 Grouping sets、Rollup、Cube

## 7. DML：Over 聚合

```sql
SELECT order_id, order_time, amount,
  SUM(amount) OVER (
    PARTITION BY product
    ORDER BY order_time
    RANGE BETWEEN INTERVAL '1' HOUR PRECEDING AND CURRENT ROW //按时间区间聚合
  //ROWS BETWEEN 5 PRECEDING AND CURRENT ROW //按行聚合
  ) AS one_hour_prod_amount_sum
FROM Orders
```
```sql
SELECT
  agg_func(agg_col) OVER (
    [PARTITION BY col1[, col2, ...]]
    ORDER BY time_col
    range_definition),
  ...
FROM ...
```
range_definition：这个标识聚合窗口的聚合数据范围，在 Flink 中有两种指定数据范围的方式。第一种为 按照行数聚合，第二种为 按照时间区间聚合

当然,如果你在一个SELECT 中有多个聚合窗口的聚合方式,FlinkSQL提供一种简化方法
```sql
//over 窗口
Table table6 =  tableEnv.sqlQuery("select user_name, COUNT(1) OVER w as cnt from clickTable WINDOW w as (PARTITION BY user_name order by et rows between unbounded preceding and current row) ");
```

## 8. DML：Joins(重要)

[Join | Apache Flink](https://nightlies.apache.org/flink/flink-docs-release-1.14/zh/docs/dev/table/sql/queries/joins/)
1. Regular Join：流与流的 Join，包括 Inner Equal Join、Outer Equal Join
 Join 的流程是左流新来一条数据之后，会和右流中符合条件的所有数据做 Join，然后输出。流的上游是无限的数据，所以要做到关联的话，Flink 会将两条流的所有数据都存储在 State 中，所以 Flink 任务的 State 会无限增大，因此你需要为 State 配置合适的 TTL，以防止 State 过大
2.  Interval Join：流与流的 Join，两条流一段时间区间内的 Join
3. Temporal Join：流与流的 Join，包括事件时间，处理时间的 Temporal Join，类似于离线中的快照 Join
4. Lookup Join：流与外部维表的 Join
5. Array Expansion：表字段的列转行，类似于 Hive 的 explode 数据炸开的列转行
6. Table Function：自定义函数的表字段的列转行，支持 Inner Join 和 Left Outer Join

## 9. DML：集合操作

1. UNION ALL：将集合合并，不做去重
2.  Intersect：交集并且去重
3. Intersect ALL：交集不做去重
4. Except：差集并且去重
5. Except ALL：差集不做去重

## 10. DML：Order By、Limit 子句(开发不用)

## 11. DML：TopN 子句

```sql
SELECT [column_list]
FROM (
   SELECT [column_list],
     ROW_NUMBER() OVER ([PARTITION BY col1[, col2...]]
       ORDER BY col1 [asc|desc][, col2 [asc|desc]...]) AS rownum
   FROM table_name)
WHERE rownum <= N [AND conditions]
```

## 12. DML：Window TopN

```sql
SELECT [column_list]
FROM (
   SELECT [column_list],
     ROW_NUMBER() OVER (PARTITION BY window_start, window_end [, col_key1...]
       ORDER BY col1 [asc|desc][, col2 [asc|desc]...]) AS rownum
   FROM table_name) -- windowing TVF
WHERE rownum <= N [AND conditions]
```

## 13. DML：Deduplication

应用场景：Deduplication 其实就是去重，也即上文介绍到的 TopN 中 row_number = 1 的场景,比如上游数据发重了，或者计算 DAU 明细数据等场景，都可以使用 Deduplication 语法去做去重
```sql
SELECT [column_list]
FROM (
   SELECT [column_list],
     ROW_NUMBER() OVER ([PARTITION BY col1[, col2...]]
       ORDER BY time_attr [asc|desc]) AS rownum
   FROM table_name)
WHERE rownum = 1
```
```sql
CREATE TABLE Orders (
  order_time  STRING,
  user        STRING,
  product     STRING,
  num         BIGINT,
  proctime AS PROCTIME()
) WITH (...);

-- remove duplicate rows on order_id and keep the first occurrence row,
-- because there shouldn't be two orders with the same order_id.
SELECT order_id, user, product, num
FROM (
  SELECT *,
    ROW_NUMBER() OVER (PARTITION BY order_id ORDER BY proctime ASC) AS row_num
  FROM Orders)
WHERE row_num = 1
```

## 14. EXPLAIN 子句

```
EXPLAIN PLAN FOR <query_statement_or_insert_statement>
```

## 15. USE、 SHOW、  LOAD、UNLOAD 子句

[USE 语句 | Apache Flink](https://nightlies.apache.org/flink/flink-docs-release-1.14/zh/docs/dev/table/sql/use/)

## 18. SQL Hints

[Hints | Apache Flink](https://nightlies.apache.org/flink/flink-docs-release-1.14/zh/docs/dev/table/sql/queries/hints/)

![参考...](/assets/img/Flink-Notes-3.webp)

# Flink SQL 手册（三）：函数与 UDF

> 系统内置函数、自定义函数的分类，以及开发 UDF 时绕不开的几条注意事项。

## 1. 函数类型

[函数 | Apache Flink](https://nightlies.apache.org/flink/flink-docs-release-1.14/zh/docs/dev/table/functions/overview/)
Flink 中的函数有两个划分标准
1. 一个划分标准是：系统（内置）函数和 Catalog 函数。系统函数没有名称空间，只能通过其名称来进行引用。 Catalog 函数属于 Catalog 和数据库，因此它们拥有 Catalog 和数据库命名空间。 用户可以通过全/部分限定名（catalog.db.func 或 db.func）或者函数名 来对 Catalog 函数进行引用。
2. 另一个划分标准是：临时函数和持久化函数。 临时函数始终由用户创建，它容易改变并且仅在会话的生命周期内有效。 持久化函数不是由系统提供，就是存储在 Catalog 中，它在会话的整个生命周期内都有效

看一下函数如何引用和函数解析优先级??

## 2. 系统内置函数

[系统（内置）函数 | Apache Flink](https://nightlies.apache.org/flink/flink-docs-release-1.14/zh/docs/dev/table/functions/systemfunctions/)

## 3. 自定义函数

当前 Flink 有如下几种函数：
1. 标量函数 将标量值转换成一个新标量值；
2. 表值函数 将标量值转换成新的行数据；
3. 聚合函数 将多行数据里的标量值转换成一个新标量值；
4. 表值聚合函数 将多行数据里的标量值转换成新的行数据；
5. 异步表值函数 是异步查询外部数据系统的特殊函数。
```sql
public class tableDemo5 {

    public static void main(String[] args) throws Exception {
        LocalStreamEnvironment env= StreamExecutionEnvironment.createLocalEnvironment();
        StreamTableEnvironment tableEnv = StreamTableEnvironment.create(env);
        //输入表
        tableEnv.executeSql("CREATE TABLE input_table( tag STRING ,uid INT, money INT ) " +
                " WITH( 'connector' = 'datagen',  " +
                " 'rows-per-second'='1',  " +
                " 'fields.uid.kind'='sequence', " +
                " 'fields.uid.start'='1'," +
                " 'fields.uid.end'='1000'," +
                " 'fields.tag.length'='1'," +
                " 'fields.money.min'='1'," +
                " 'fields.money.max'='1000')");

        //输出表
        tableEnv.executeSql("CREATE TABLE out_Table (tag STRING, money_2 BIGINT, money BIGINT ) WITH ( 'connector' = 'print' )");
        //注册自定义标量函数
        tableEnv.createTemporarySystemFunction("myDouble",DoubleFunction.class);
        tableEnv.executeSql("INSERT INTO out_Table SELECT tag ,myDouble(money),money FROM input_table");
        env.execute();

    }

    public static class DoubleFunction extends ScalarFunction {
        public Integer eval(Integer money) {
            return money * 2;
        }
    }
}
```
如果你的函数在初始化时，是有入参的，那么需要你的入参是 `Serializable` 的。即 Java 中需要继承 Serializable 接口
```sql
public class tableDemo6 {

    public static void main(String[] args) throws Exception {
        LocalStreamEnvironment env= StreamExecutionEnvironment.createLocalEnvironment();
        StreamTableEnvironment tableEnv = StreamTableEnvironment.create(env);
        //输入表
        tableEnv.executeSql("CREATE TABLE input_table( tag STRING ,uid INT, money INT ) " +
                " WITH( 'connector' = 'datagen',  " +
                " 'rows-per-second'='1',  " +
                " 'fields.uid.kind'='sequence', " +
                " 'fields.uid.start'='1'," +
                " 'fields.uid.end'='1000'," +
                " 'fields.tag.length'='1'," +
                " 'fields.money.min'='1'," +
                " 'fields.money.max'='1000')");

        //输出表
        tableEnv.executeSql("CREATE TABLE out_Table (tag STRING, money_2 BIGINT, money BIGINT ) WITH ( 'connector' = 'print' )");
        //注册自定义标量函数
        tableEnv.createTemporarySystemFunction("myDouble",new DoubleFunction(false));
        tableEnv.executeSql("INSERT INTO out_Table SELECT tag ,myDouble(money),money FROM input_table");
        env.execute();

    }

    public static class DoubleFunction extends ScalarFunction {
        private boolean endInclusive;

        public DoubleFunction(boolean endInclusive) {
            this.endInclusive = endInclusive;
        }

        public Integer eval(Integer money) {
            if (endInclusive) {
                 return money * 2;
            }
            return  money;
        }
    }
}
```

## 4. 开发UDF的需知事项

1. 首先需要继承 Flink SQL UDF 体系提供的基类，每种 UDF 实现都有不同的基类
2. 实现 UDF 执行逻辑函数，不同类型的 UDF 需要实现不同的执行逻辑函数
3. 注意 UDF 入参、出参类型推导，Flink 在一些基础类型上的是可以直接推导出类型信息的，但是一些复杂类型就无能为力了，这里需要用户主动介入
4. 明确 UDF 输出结果是否是定值，如果是定值则 Flink 会在生成计划时就执行一遍，得出结果，然后使用这个定值的结果作为后续的执行逻辑的参数，这样可以做到不用在 Flink SQL 任务运行时每次都执行一次，会有性能优化
5. 巧妙运用运行时上下文，可以在任务运行前加载到一些外部资源、上下文配置信息，扩展 UDF 能力

# 电商用户行为分析（一）：热门商品、热门页面与 PV/UV

> 用窗口和状态算实时热门商品、热门页面，再做最基础的 PV、UV 统计。

## 1.实时热门商品统计

>日志字段有用户id 商品种类 类别 行为类型(PV) 时间
要求统计某段时间内的tonN商品种类以及其数量
思路:典型的滑动窗口案例
首先按商品类型分类获取其数量特征
自定义aggregate获取聚合后要的字段:商品类型,结束时间,热门度
然后按结束时间来分类
使用Liststate状态存储时间段内的种类和数量
使用定时器处理迟到数据
装入list中排序获取topN

**读取文件,实际开发用kafka懒得起集群了.....**

## 示例数据

```text
866796,534083,4203730,pv,1511658000
937166,321683,2355072,pv,1511658000
156905,2901727,3001296,pv,1511658000
758810,5109495,1575622,pv,1511658000
107304,111477,4173315,pv,1511658000
452437,3255022,5099474,pv,1511658000
813974,1332724,2520771,buy,1511658000
524395,3887779,2366905,pv,1511658000
470572,3760258,1299190,pv,1511658001
543789,3110556,4558987,cart,1511658001
354759,2191348,4756105,pv,1511658001
382009,2123538,4801426,pv,1511658001
677046,1598945,4145813,pv,1511658001
```

```sql
public class UserBehavior {
/**
 * Created with IntelliJ IDEA.
 * Description: 
 * User: 
 * Date: 2021-02-07
 * Time: 21:16
 */
   private Long userId;
   private Long itemId;
   private Long category;
   private String behavior;
   private Long timestamp;

    public UserBehavior() {
    }

    public UserBehavior(Long userId, Long itemId, Long category, String behavior, Long timestamp) {
        this.userId = userId;
        this.itemId = itemId;
        this.category = category;
        this.behavior = behavior;
        this.timestamp = timestamp;
    }

    @Override
    public String toString() {
        return "UserBehavior{" +
                "userId=" + userId +
                ", itemId=" + itemId +
                ", category=" + category +
                ", behavior='" + behavior + '\'' +
                ", timestamp=" + timestamp +
                '}';
    }

    public Long getUserId() {
        return userId;
    }

    public void setUserId(Long userId) {
        this.userId = userId;
    }

    public Long getItemId() {
        return itemId;
    }

    public void setItemId(Long itemId) {
        this.itemId = itemId;
    }

    public Long getCategory() {
        return category;
    }

    public void setCategory(Long category) {
        this.category = category;
    }

    public String getBehavior() {
        return behavior;
    }

    public void setBehavior(String behavior) {
        this.behavior = behavior;
    }

    public Long getTimestamp() {
        return timestamp;
    }

    public void setTimestamp(Long timestamp) {
        this.timestamp = timestamp;
    }
}

```
```sql

public class ItemViewCount {
    /**
     * Created with IntelliJ IDEA.
     * Description:
     * User:
     * Date: 2021-02-07
     * Time: 21:20
     */
    private Long itemId;
    private Long windowEnd;
    private Long count;

    @Override
    public String toString() {
        return "ItemViewCount{" +
                "itemId=" + itemId +
                ", windowEnd=" + windowEnd +
                ", count=" + count +
                '}';
    }

    public Long getItemId() {
        return itemId;
    }

    public void setItemId(Long itemId) {
        this.itemId = itemId;
    }

    public Long getWindowEnd() {
        return windowEnd;
    }

    public void setWindowEnd(Long windowEnd) {
        this.windowEnd = windowEnd;
    }

    public Long getCount() {
        return count;
    }

    public void setCount(Long count) {
        this.count = count;
    }

    public ItemViewCount(Long itemId, Long windowEnd, Long count) {
        this.itemId = itemId;
        this.windowEnd = windowEnd;
        this.count = count;
    }

    public ItemViewCount() {
    }
}

```
```sql

public class HotItem {
    /**
     * Created with IntelliJ IDEA.
     * Description:
     * User:
     * Date: 2021-02-06
     * Time: 23:02
     */
    public static void main(String[] args) throws Exception {
        StreamExecutionEnvironment env = StreamExecutionEnvironment.createLocalEnvironmentWithWebUI(new Configuration());
        env.setParallelism(1);
        env.setStreamTimeCharacteristic(TimeCharacteristic.EventTime);
        DataStreamSource<String> source = env.readTextFile("C:\\Users\\hp\\IdeaProjects\\Flink_Java\\src\\main\\resources\\UserBehavior.csv");
        SingleOutputStreamOperator<UserBehavior> map = source.map(new RichMapFunction<String, UserBehavior>() {
            @Override
            public UserBehavior map(String s) throws Exception {
                String[] split = s.split(",");
                return new UserBehavior(Long.parseLong(split[0]), Long.parseLong(split[1]), Long.parseLong(split[2]), split[3], Long.parseLong(split[4]));
            }
        }).assignTimestampsAndWatermarks(new AscendingTimestampExtractor<UserBehavior>() {
            @Override
            public long extractAscendingTimestamp(UserBehavior element) {
                return element.getTimestamp() * 1000L;
            }
        });

        //过滤
        SingleOutputStreamOperator<UserBehavior> filter = map.filter(new FilterFunction<UserBehavior>() {
            @Override
            public boolean filter(UserBehavior userBehavior) throws Exception {
                return "pv".equals(userBehavior.getBehavior());
            }
        });

        //分组开窗
        KeyedStream<UserBehavior, Tuple> keyBy = filter.keyBy("itemId");

        WindowedStream<UserBehavior, Tuple, TimeWindow> window = keyBy.timeWindow(Time.hours(1), Time.minutes(5));
        // WindowedStream<UserBehavior, Tuple, TimeWindow> window = keyBy.window(SlidingEventTimeWindows.of(Time.hours(1), Time.minutes(5)));

        //注意不要导错包
        SingleOutputStreamOperator<ItemViewCount> aggregate = window.aggregate(new ItemAgg(), new WindowItemResult());

        //按照windowend重新keyby
        SingleOutputStreamOperator<String> process = aggregate.keyBy("windowEnd").process(new KeyedProcessFunction<Tuple, ItemViewCount, String>() {

            ListState<ItemViewCount> listState;

            @Override
            public void open(Configuration parameters) throws Exception {
                listState = getRuntimeContext()
                        .getListState(new ListStateDescriptor<>("lst-state", ItemViewCount.class));
            }

            @Override
            public void processElement(ItemViewCount value, Context ctx, Collector<String> out) throws Exception {
                //每来一条数据执行一次,并且注册定时器,由于是按时间来划分窗口的所以只有一个定时器
                listState.add(value);
                ctx.timerService().registerEventTimeTimer(value.getWindowEnd() + 1L);
            }

            @Override
            public void onTimer(long timestamp, OnTimerContext ctx, Collector<String> out) throws Exception {
                ArrayList<ItemViewCount> viewCounts = Lists.newArrayList(listState.get().iterator());
                viewCounts.sort(new Comparator<ItemViewCount>() {
                    @Override
                    public int compare(ItemViewCount t0, ItemViewCount t1) {
                        if (t0.getCount() > t1.getCount()) {
                            return -1;
                        } else if (t0.getCount().equals(t1.getCount())) {
                            return 0;
                        } else {
                            return 1;
                        }
                    }
                });
                StringBuffer buffer = new StringBuffer();
                buffer.append("窗口结束时间").append(new Timestamp(timestamp - 1)).append("\n");
                //获取topN
                for (int i = 0; i < Math.min(3, viewCounts.size()); i++) {
                    ItemViewCount viewCount = viewCounts.get(i);
                    buffer.append("Nom").append(i + 1).append("类型").append(viewCount.getItemId()).append("热门度").append(viewCount.getCount()).append("\n");;
                }
                buffer.append("\n");
                buffer.append("=======");
                buffer.append("\n");

                Thread.sleep(1000L);
                out.collect(buffer.toString());
            }
        });
        process.print();
        env.execute("job");

    }

    public static class ItemAgg implements AggregateFunction<UserBehavior, Long, Long> {

        @Override
        public Long createAccumulator() {
            return 0L;
        }

        @Override
        public Long add(UserBehavior userBehavior, Long aLong) {
            return aLong + 1L;
        }

        @Override
        public Long getResult(Long aLong) {
            return aLong;
        }

        @Override
        public Long merge(Long aLong, Long acc1) {
            return null;
        }
    }

    public static class WindowItemResult implements WindowFunction<Long, ItemViewCount, Tuple, TimeWindow> {
        @Override
        public void apply(Tuple tuple, TimeWindow window, Iterable<Long> input, Collector<ItemViewCount> out) throws Exception {
            Long itemId = tuple.getField(0);
            Long windowEnd = window.getEnd();
            Long aLong = input.iterator().next();
            out.collect(new ItemViewCount(itemId, windowEnd, aLong));
        }
    }

}

```

## 2.实时热门页面统计

>同上一个案例相同的思路
用到的其他知识点:
设置水位线延迟数据到达时间
正则匹配过滤出符合条件的日志记录
处理迟到数据的三重保证的
1.水位线
2.允许迟到数据 .allowedLateness(Time.minutes(1L));窗口不关闭,继续等待
3.侧输出流
问题的处理:允许的延迟数据到达只会更新agg之前还在等待的窗口聚合结果,但是定时器并不会触发,因为来的是过时的数据,但是过时的定时器也会触发,在水位线更新时会触发,但是由于我们设置的list,每来一条聚合结果就会添加到list的状态中,会出现刷榜的情况,如果采取clearing,那么就会全部清除,显然是不符合题意的
对问题的进一步处理:
使用maplist,设置另一个定时器来真正关闭窗口和清除状态

## 示例数据

```sql
83.149.9.216 - - 17/05/2015:10:05:24 +0000 GET /presentations/logstash-monitorama-2013/images/1983_delorean_dmc-12-pic-38289.jpeg
83.149.9.216 - - 17/05/2015:10:05:54 +0000 GET /presentations/logstash-monitorama-2013/images/simple-inputs-filters-outputs.jpg
83.149.9.216 - - 17/05/2015:10:05:33 +0000 GET /presentations/logstash-monitorama-2013/images/tiered-outputs-to-inputs.jpg
83.149.9.216 - - 17/05/2015:10:05:56 +0000 GET /favicon.ico
24.236.252.67 - - 17/05/2015:10:05:40 +0000 GET /favicon.ico
93.114.45.13 - - 17/05/2015:10:05:14 +0000 GET /articles/dynamic-dns-with-dhcp/
93.114.45.13 - - 17/05/2015:10:05:04 +0000 GET /reset.css
93.114.45.13 - - 17/05/2015:10:05:45 +0000 GET /style2.css
```

```sql
public class LogEvent {
    /**
     * Created with IntelliJ IDEA.
     * Description:
     * User:
     * Date: 2021-02-08
     * Time: 21:33
     */
    private String ip;
    private String userId;
    private Long timestamp;
    private String method;
    private String url;

    @Override
    public String toString() {
        return "LogEvent{" +
                "ip='" + ip + '\'' +
                ", userId='" + userId + '\'' +
                ", timestamp=" + timestamp +
                ", method='" + method + '\'' +
                ", url='" + url + '\'' +
                '}';
    }

    public String getIp() {
        return ip;
    }

    public void setIp(String ip) {
        this.ip = ip;
    }

    public String getUserId() {
        return userId;
    }

    public void setUserId(String userId) {
        this.userId = userId;
    }

    public Long getTimestamp() {
        return timestamp;
    }

    public void setTimestamp(Long timestamp) {
        this.timestamp = timestamp;
    }

    public String getMethod() {
        return method;
    }

    public void setMethod(String method) {
        this.method = method;
    }

    public String getUrl() {
        return url;
    }

    public void setUrl(String url) {
        this.url = url;
    }

    public LogEvent() {
    }

    public LogEvent(String ip, String userId, Long timestamp, String method, String url) {
        this.ip = ip;
        this.userId = userId;
        this.timestamp = timestamp;
        this.method = method;
        this.url = url;
    }
}

```
```sql

public class PageViewCount {
    /**
     * Created with IntelliJ IDEA.
     * Description:
     * User:
     * Date: 2021-02-08
     * Time: 21:34
     */
    private String url;
    private Long windowEnd;
    private Long count;

    @Override
    public String toString() {
        return "PageViewCount{" +
                "url='" + url + '\'' +
                ", windowEnd=" + windowEnd +
                ", count=" + count +
                '}';
    }

    public String getUrl() {
        return url;
    }

    public void setUrl(String url) {
        this.url = url;
    }

    public Long getWindowEnd() {
        return windowEnd;
    }

    public void setWindowEnd(Long windowEnd) {
        this.windowEnd = windowEnd;
    }

    public Long getCount() {
        return count;
    }

    public void setCount(Long count) {
        this.count = count;
    }

    public PageViewCount(String url, Long windowEnd, Long count) {
        this.url = url;
        this.windowEnd = windowEnd;
        this.count = count;
    }

    public PageViewCount() {
    }
}

```
```sql

public class HotPages {
    /**
     * Created with IntelliJ IDEA.
     * Description:
     * User:
     * Date: 2021-02-08
     * Time: 21:36
     * 83.149.9.216 - - 17/05/2015:10:05:56 +0000 GET /favicon.ico
     */
    public static void main(String[] args) throws Exception {
        StreamExecutionEnvironment env = StreamExecutionEnvironment.createLocalEnvironmentWithWebUI(new Configuration());
        env.setParallelism(1);
        env.setStreamTimeCharacteristic(TimeCharacteristic.EventTime);
        //URL url = HotPages.class.getResource("/apache.log");
        DataStreamSource<String> source = env.readTextFile("C:\\Users\\hp\\IdeaProjects\\Flink_Java\\src\\main\\resources\\apache.log");
        SingleOutputStreamOperator<LogEvent> watermarks = source.map(new MapFunction<String, LogEvent>() {
            @Override
            public LogEvent map(String s) throws Exception {
                String[] split = s.split(" ");
                SimpleDateFormat sdf = new SimpleDateFormat("dd/MM/yyyy:HH:mm:ss");
                Long time = sdf.parse(split[3]).getTime();
                return new LogEvent(split[0], split[1], time, split[5], split[6]);

            }
            //对乱序数据的处理,设置水位线,并延迟1分钟
        }).assignTimestampsAndWatermarks(new BoundedOutOfOrdernessTimestampExtractor<LogEvent>(Time.minutes(1L)) {
            @Override
            public long extractTimestamp(LogEvent element) {
                return element.getTimestamp();
            }
        });
        //过滤出类型是get的log
        SingleOutputStreamOperator<LogEvent> filter1 = watermarks.filter(x -> "GET".equals(x.getMethod()));

        //正则
        SingleOutputStreamOperator<LogEvent> filter = filter1.filter(new FilterFunction<LogEvent>() {
            @Override
            public boolean filter(LogEvent logEvent) throws Exception {
                String regex = "^((?!\\.(css|js|ico|png)$).)*$";
                // return Pattern.matches(regex, logEvent.getMethod());
                return  logEvent.getUrl().matches(regex);
            }
        });
        //分组,滑动窗口
        WindowedStream<LogEvent, String, TimeWindow> timeWindow = filter.keyBy(LogEvent::getUrl).timeWindow(Time.minutes(10L), Time.seconds(5));

        SingleOutputStreamOperator<PageViewCount> aggregate = timeWindow.aggregate(new AggregateFunction<LogEvent, Long, Long>() {
            @Override
            public Long createAccumulator() {
                return 0L;
            }

            @Override
            public Long add(LogEvent logEvent, Long aLong) {
                return aLong + 1;
            }

            @Override
            public Long getResult(Long aLong) {
                return aLong;
            }

            @Override
            public Long merge(Long aLong, Long acc1) {
                return null;
            }
        }, new WindowFunction<Long, PageViewCount, String, TimeWindow>() {
            @Override
            public void apply(String s, TimeWindow window, Iterable<Long> input, Collector<PageViewCount> out) throws Exception {
                Long aLong = input.iterator().next();
                out.collect(new PageViewCount(s, window.getEnd(), aLong));
            }
        });

        aggregate.keyBy(PageViewCount::getWindowEnd).process(new KeyedProcessFunction<Long, PageViewCount, String>() {

            ListState<PageViewCount> listState ;
            @Override
            public void open(Configuration parameters) throws Exception {
                listState = getRuntimeContext().getListState(new ListStateDescriptor<>("page-count", PageViewCount.class));
            }

            @Override
            public void processElement(PageViewCount value, Context ctx, Collector<String> out) throws Exception {
                     listState.add(value);
                     ctx.timerService().registerEventTimeTimer(value.getWindowEnd() + 1);

            }

            @Override
            public void onTimer(long timestamp, OnTimerContext ctx, Collector<String> out) throws Exception {
                ArrayList<PageViewCount> counts = Lists.newArrayList(listState.get().iterator());
                counts.sort((x1,x2)-> - Long.compare(x1.getCount(),x2.getCount()));

                StringBuffer buffer = new StringBuffer();
                buffer.append("窗口结束时间").append(new Timestamp(timestamp - 1)).append("\n");
                for (int i = 0; i < Math.min(3,counts.size()); i++) {
                    PageViewCount pageViewCount = counts.get(i);
                    buffer.append("NUMBER ").append(1+i).append("url=").append(pageViewCount.getUrl())
                            .append("热门度").append(pageViewCount.getCount()).append("\n");
                }
                buffer.append("====="+"\n");
                //Thread.sleep(1000L);
                out.collect(buffer.toString());

            }
        }).print();

        env.execute("job");
    }
}

```
>maplist,注册另一个定时器来关闭窗口
```sql

public class HotPages {
    /**
     * Created with IntelliJ IDEA.
     * Description:
     * User:
     * Date: 2021-02-08
     * Time: 21:36
     * 83.149.9.216 - - 17/05/2015:10:05:56 +0000 GET /favicon.ico
     */
    public static void main(String[] args) throws Exception {
        StreamExecutionEnvironment env = StreamExecutionEnvironment.createLocalEnvironmentWithWebUI(new Configuration());
        env.setParallelism(1);
        env.setStreamTimeCharacteristic(TimeCharacteristic.EventTime);
        //URL url = HotPages.class.getResource("/apache.log");
        DataStreamSource<String> source = env.readTextFile("C:\\Users\\hp\\IdeaProjects\\Flink_Java\\src\\main\\resources\\apache.log");
        SingleOutputStreamOperator<LogEvent> watermarks = source.map(new MapFunction<String, LogEvent>() {
            @Override
            public LogEvent map(String s) throws Exception {
                String[] split = s.split(" ");
                SimpleDateFormat sdf = new SimpleDateFormat("dd/MM/yyyy:HH:mm:ss");
                Long time = sdf.parse(split[3]).getTime();
                return new LogEvent(split[0], split[1], time, split[5], split[6]);

            }
            //对乱序数据的处理,设置水位线,并延迟1分钟
        }).assignTimestampsAndWatermarks(new BoundedOutOfOrdernessTimestampExtractor<LogEvent>(Time.seconds(1L)) {
            @Override
            public long extractTimestamp(LogEvent element) {
                return element.getTimestamp();
            }
        });
        //过滤出类型是get的log
        SingleOutputStreamOperator<LogEvent> filter1 = watermarks.filter(x -> "GET".equals(x.getMethod()));

        //正则
        SingleOutputStreamOperator<LogEvent> filter = filter1.filter(new FilterFunction<LogEvent>() {
            @Override
            public boolean filter(LogEvent logEvent) throws Exception {
                String regex = "^((?!\\.(css|js|ico|png)$).)*$";
                // return Pattern.matches(regex, logEvent.getMethod());
                return logEvent.getUrl().matches(regex);
            }
        });
        //定义一个测输出流,注意打大括号
        OutputTag<LogEvent> latelog = new OutputTag<LogEvent>("latelog") {
        };

        //分组,滑动窗口
        WindowedStream<LogEvent, String, TimeWindow> timeWindow = filter.keyBy(LogEvent::getUrl).timeWindow(Time.minutes(10L), Time.seconds(5))
                //允许迟到数据
                .allowedLateness(Time.minutes(1L))
                .sideOutputLateData(latelog);

        SingleOutputStreamOperator<PageViewCount> aggregate = timeWindow.aggregate(new AggregateFunction<LogEvent, Long, Long>() {
            @Override
            public Long createAccumulator() {
                return 0L;
            }

            @Override
            public Long add(LogEvent logEvent, Long aLong) {
                return aLong + 1;
            }

            @Override
            public Long getResult(Long aLong) {
                return aLong;
            }

            @Override
            public Long merge(Long aLong, Long acc1) {
                return null;
            }
        }, new WindowFunction<Long, PageViewCount, String, TimeWindow>() {
            @Override
            public void apply(String s, TimeWindow window, Iterable<Long> input, Collector<PageViewCount> out) throws Exception {
                Long aLong = input.iterator().next();
                out.collect(new PageViewCount(s, window.getEnd(), aLong));
            }
        });

        //获取测输出流
        DataStream<LogEvent> sideOutput = aggregate.getSideOutput(latelog);

        aggregate.keyBy(PageViewCount::getWindowEnd).process(new KeyedProcessFunction<Long, PageViewCount, String>() {

            // ListState<PageViewCount> listState ;
            MapState<String, Long> mapState;

            @Override
            public void open(Configuration parameters) throws Exception {
                // listState = getRuntimeContext().getListState(new ListStateDescriptor<>("page-count", PageViewCount.class));
                mapState = getRuntimeContext().getMapState(new MapStateDescriptor<String, Long>("PAGE-COUNT", String.class, Long.class));
            }

            @Override
            public void processElement(PageViewCount value, Context ctx, Collector<String> out) throws Exception {
                //listState.add(value);
                mapState.put(value.getUrl(), value.getCount());
                ctx.timerService().registerEventTimeTimer(value.getWindowEnd() + 1);

                //注册一个定时器,用来真正的关闭窗口,作用是清除窗口状态的信息
                ctx.timerService().registerEventTimeTimer(value.getWindowEnd() + 60 * 1000L);

            }

            @Override
            public void onTimer(long timestamp, OnTimerContext ctx, Collector<String> out) throws Exception {
                // ArrayList<PageViewCount> counts = Lists.newArrayList(listState.get().iterator());
                //用来判断是否要关闭窗口
                if (timestamp == ctx.getCurrentKey() + 60 * 1000L) {
                    mapState.clear();
                    return;
                }
                ArrayList<Map.Entry<String, Long>> counts = Lists.newArrayList(mapState.entries().iterator());
                counts.sort((x1, x2) -> -Long.compare(x1.getValue(), x2.getValue()));

                StringBuffer buffer = new StringBuffer();
                buffer.append("窗口结束时间").append(new Timestamp(timestamp - 1)).append("\n");
                for (int i = 0; i < Math.min(3, counts.size()); i++) {
                   // PageViewCount pageViewCount = counts.get(i);
                    Map.Entry<String, Long> longEntry = counts.get(i);
                    buffer.append("NUMBER ").append(1 + i).append("url=").append(longEntry.getKey())
                            .append("热门度").append(longEntry.getValue()).append("\n");
                }
                buffer.append("=====" + "\n");
                Thread.sleep(1000L);
                out.collect(buffer.toString());

            }
        }).print();

        env.execute("job");
    }
}

```

## 3.PV统计

>为什么不用windowall,因为只有一个分区
使用keyby,避免数据倾斜,可以使用随机数
```sql
class PageView {
    /**
     * Created with IntelliJ IDEA.
     * Description:
     * User:
     * Date: 2021-02-15
     * Time: 17:03
     */
    public static void main(String[] args) throws Exception {
        StreamExecutionEnvironment eve = StreamExecutionEnvironment.createLocalEnvironmentWithWebUI(new Configuration());
        eve.setParallelism(1);
        eve.setStreamTimeCharacteristic(TimeCharacteristic.EventTime);
        DataStreamSource<String> source = eve.readTextFile("C:\\Users\\hp\\IdeaProjects\\Flink_Java\\src\\main\\resources\\UserBehavior.csv");
        SingleOutputStreamOperator<UserBehavior> map = source.map(new MapFunction<String, UserBehavior>() {
            @Override
            public UserBehavior map(String s) throws Exception {
                String[] split = s.split(",");
                return new UserBehavior(Long.parseLong(split[0]), Long.parseLong(split[1]), Long.parseLong(split[2]), split[3], Long.parseLong(split[4]));
            }
        }).assignTimestampsAndWatermarks(new AscendingTimestampExtractor<UserBehavior>() {
            @Override
            public long extractAscendingTimestamp(UserBehavior element) {
                return element.getTimestamp() * 1000L;
            }
        });
        SingleOutputStreamOperator<UserBehavior> filter = map.filter(data -> "pv".equals(data.getBehavior()));
        SingleOutputStreamOperator<Tuple2<Integer, Long>> map1 = filter.map(new MapFunction<UserBehavior, Tuple2<Integer, Long>>() {
            @Override
            public Tuple2<Integer, Long> map(UserBehavior userBehavior) throws Exception {
                Random random = new Random();
                return Tuple2.of(random.nextInt(10), 1L);
            }
        });
        SingleOutputStreamOperator<ItemViewCount> aggregate = map1.keyBy(data -> data.f0).timeWindow(Time.hours(1L)).aggregate(new AggregateFunction<Tuple2<Integer, Long>, Long, Long>() {
            @Override
            public Long createAccumulator() {
                return 0L;
            }

            @Override
            public Long add(Tuple2<Integer, Long> integerLongTuple2, Long aLong) {
                return aLong + 1;
            }

            @Override
            public Long getResult(Long aLong) {
                return aLong;
            }

            @Override
            public Long merge(Long aLong, Long acc1) {
                return null;
            }
        }, new WindowFunction<Long, ItemViewCount, Integer, TimeWindow>() {
            @Override
            public void apply(Integer integer, TimeWindow window, Iterable<Long> input, Collector<ItemViewCount> out) throws Exception {
                out.collect(new ItemViewCount(Long.parseLong(integer.toString()), window.getEnd(), input.iterator().next()));
            }
        });

        aggregate.keyBy(ItemViewCount::getWindowEnd)
                .process(new KeyedProcessFunction<Long, ItemViewCount, ItemViewCount
                        >() {

                    ValueState<Long> valueState;

                    @Override
                    public void open(Configuration parameters) throws Exception {
                        valueState = getRuntimeContext().getState(new ValueStateDescriptor<Long>("long", Long.class, 0L));
                    }

                    @Override
                    public void processElement(ItemViewCount value, Context ctx, Collector<ItemViewCount> out) throws Exception {
                        valueState.update(valueState.value() + value.getCount());
                        ctx.timerService().registerEventTimeTimer(value.getWindowEnd() + 1);
                    }

                    @Override
                    public void onTimer(long timestamp, OnTimerContext ctx, Collector<ItemViewCount> out) throws Exception {
                        out.collect(new ItemViewCount(1L, ctx.getCurrentKey(), valueState.value()));
                        valueState.clear();

                    }
                }).print();

        eve.execute("job");

    }
}

```
统计结果
```
4> ItemViewCount{itemId=1, windowEnd=1511679600000, count=50838}
7> ItemViewCount{itemId=1, windowEnd=1511672400000, count=44499}
5> ItemViewCount{itemId=1, windowEnd=1511665200000, count=48022}
8> ItemViewCount{itemId=1, windowEnd=1511668800000, count=47298}
8> ItemViewCount{itemId=1, windowEnd=1511683200000, count=52296}
1> ItemViewCount{itemId=1, windowEnd=1511676000000, count=48649}
3> ItemViewCount{itemId=1, windowEnd=1511661600000, count=41890}
3> ItemViewCount{itemId=1, windowEnd=1511686800000, count=52552}
3> ItemViewCount{itemId=1, windowEnd=1511690400000, count=48292}
5> ItemViewCount{itemId=1, windowEnd=1511694000000, count=13}
```

## 4.UV统计

>方案一 set去重版
```sql
public class UV1 {
    /**
     * Created with IntelliJ IDEA.
     * Description:
     * User:
     * Date: 2021-02-15
     * Time: 22:12
     */
    public static void main(String[] args) throws Exception {
        StreamExecutionEnvironment eve = StreamExecutionEnvironment.createLocalEnvironmentWithWebUI(new Configuration());
        eve.setParallelism(1);
        eve.setStreamTimeCharacteristic(TimeCharacteristic.EventTime);
        DataStreamSource<String> source = eve.readTextFile("C:\\Users\\hp\\IdeaProjects\\Flink_Java\\src\\main\\resources\\UserBehavior.csv");
        SingleOutputStreamOperator<UserBehavior> map = source.map(new MapFunction<String, UserBehavior>() {
            @Override
            public UserBehavior map(String s) throws Exception {
                String[] split = s.split(",");
                return new UserBehavior(Long.parseLong(split[0]), Long.parseLong(split[1]), Long.parseLong(split[2]), split[3], Long.parseLong(split[4]));
            }
        }).assignTimestampsAndWatermarks(new AscendingTimestampExtractor<UserBehavior>() {
            @Override
            public long extractAscendingTimestamp(UserBehavior element) {
                return element.getTimestamp() * 1000L;
            }
        });
        SingleOutputStreamOperator<UserBehavior> filter = map.filter(data -> "pv".equals(data.getBehavior()));

        filter.timeWindowAll(Time.hours(1L)).apply(new AllWindowFunction<UserBehavior, Tuple3<String,Long,Long>, TimeWindow>() {

            @Override
            public void apply(TimeWindow window, Iterable<UserBehavior> values, Collector<Tuple3<String, Long, Long>> out) throws Exception {
                HashSet<Long> longs = new HashSet<>();
                for (UserBehavior value : values) {
                     longs.add(value.getUserId());
                }
                out.collect(Tuple3.of("uv1",window.getEnd(),(long)longs.size()));
            }
        }).print();
        eve.execute("job");
    }
}
```
>方案二 布隆过滤器
```sql
public class UvWithBloomFilter {
  public static void main(String[] args) throws Exception {
    // 1. 创建执行环境
    StreamExecutionEnvironment env = StreamExecutionEnvironment.getExecutionEnvironment();
    // 设置并行度为1
    env.setParallelism(1);

    // 2. 从csv文件中获取数据
    URL resource = UniqueVisitor.class.getResource("/UserBehavior.csv");
    DataStream<String> inputStream = env.readTextFile(resource.getPath());

    // 3. 转换成POJO,分配时间戳和watermark
    DataStream<UserBehavior> dataStream = inputStream.map(line -> {
      String[] fields = line.split(",");
      return new UserBehavior(new Long(fields[0]), new Long(fields[1]), new Integer(fields[2]), fields[3], new Long(fields[4]));
    }).assignTimestampsAndWatermarks(new AssignerWithPeriodicWatermarksAdapter.Strategy<>(
      new BoundedOutOfOrdernessTimestampExtractor<UserBehavior>(Time.of(200, TimeUnit.MILLISECONDS)) {
        @Override
        public long extractTimestamp(UserBehavior element) {
          return element.getTimestamp() * 1000L;
        }
      }
    ));

    // 开窗统计uv值
    SingleOutputStreamOperator<PageViewCount> uvStream = dataStream
      .filter(data -> "pv".equals(data.getBehavior()))
      .timeWindowAll(Time.hours(1))
      .trigger(new MyTrigger())
      .process(new UvCountResultWithBloomFliter());

    uvStream.print();

    env.execute("uv count with bloom filter job");
  }

  // 自定义触发器
  public static class MyTrigger extends Trigger<UserBehavior, TimeWindow> {
    @Override
    public TriggerResult onElement(UserBehavior element, long timestamp, TimeWindow window, TriggerContext ctx) throws Exception {
      // 每一条数据来到，直接触发窗口计算，并且直接清空窗口
      return TriggerResult.FIRE_AND_PURGE;
    }

    @Override
    public TriggerResult onProcessingTime(long time, TimeWindow window, TriggerContext ctx) throws Exception {
      return TriggerResult.CONTINUE;
    }

    @Override
    public TriggerResult onEventTime(long time, TimeWindow window, TriggerContext ctx) throws Exception {
      return TriggerResult.CONTINUE;
    }

    @Override
    public void clear(TimeWindow window, TriggerContext ctx) throws Exception {
    }
  }

  // 自定义一个布隆过滤器
  public static class MyBloomFilter {
    // 定义位图的大小，一般需要定义为2的整次幂
    private Integer cap;

    public MyBloomFilter(Integer cap) {
      this.cap = cap;
    }

    // 实现一个hash函数
    public Long hashCode(String value, Integer seed) {
      Long result = 0L;
      for (int i = 0; i < value.length(); i++) {
        result = result * seed + value.charAt(i);
      }
      return result & (cap - 1);
    }
  }

  // 实现自定义的处理函数
  public static class UvCountResultWithBloomFliter extends ProcessAllWindowFunction<UserBehavior, PageViewCount, TimeWindow> {
    // 定义jedis连接和布隆过滤器
    Jedis jedis;
    MyBloomFilter myBloomFilter;

    @Override
    public void open(Configuration parameters) throws Exception {
      jedis = new Jedis("localhost", 6379);
      myBloomFilter = new MyBloomFilter(1 << 29);    // 要处理1亿个数据，用64MB大小的位图
    }

    @Override
    public void process(Context context, Iterable<UserBehavior> elements, Collector<PageViewCount> out) throws Exception {
      // 将位图和窗口count值全部存入redis，用windowEnd作为key
      Long windowEnd = context.window().getEnd();
      String bitmapKey = windowEnd.toString();
      // 把count值存成一张hash表
      String countHashName = "uv_count";
      String countKey = windowEnd.toString();

      // 1. 取当前的userId
      Long userId = elements.iterator().next().getUerId();

      // 2. 计算位图中的offset
      Long offset = myBloomFilter.hashCode(userId.toString(), 61);

      // 3. 用redis的getbit命令，判断对应位置的值
      Boolean isExist = jedis.getbit(bitmapKey, offset);

      if (!isExist) {
        // 如果不存在，对应位图位置置1
        jedis.setbit(bitmapKey, offset, true);

        // 更新redis中保存的count值
        Long uvCount = 0L;    // 初始count值
        String uvCountString = jedis.hget(countHashName, countKey);
        if (uvCountString != null && !"".equals(uvCountString)) {
          uvCount = Long.valueOf(uvCountString);
        }
        jedis.hset(countHashName, countKey, String.valueOf(uvCount + 1));

        out.collect(new PageViewCount("uv", windowEnd, uvCount + 1));
      }
    }

    @Override
    public void close() throws Exception {
      jedis.close();
    }
  }
}
```
统计结果
```
PageViewCount{url='uv', windowEnd=1511661600000, count=7469}
PageViewCount{url='uv', windowEnd=1511661600000, count=7470}
PageViewCount{url='uv', windowEnd=1511661600000, count=7471}
PageViewCount{url='uv', windowEnd=1511661600000, count=7472}
PageViewCount{url='uv', windowEnd=1511661600000, count=7473}
PageViewCount{url='uv', windowEnd=1511661600000, count=7474}
```

# 电商用户行为分析（二）：APP 推广与广告点击

> 按渠道统计市场推广效果，并用广播状态过滤刷单黑名单。

## 1.APP市场推广统计

>对用户渠道来源进行统计
```

public class MarketingUserBehavior {

    private Long userId;
    private String behavior;
    private String channel;//渠道
    private Long timestamp;

    @Override
    public String toString() {
        return "MarketingUserBehavior{" +
                "userId=" + userId +
                ", behavior='" + behavior + '\'' +
                ", channel='" + channel + '\'' +
                ", timestamp=" + timestamp +
                '}';
    }

    public Long getUserId() {
        return userId;
    }

    public void setUserId(Long userId) {
        this.userId = userId;
    }

    public String getBehavior() {
        return behavior;
    }

    public void setBehavior(String behavior) {
        this.behavior = behavior;
    }

    public String getChannel() {
        return channel;
    }

    public void setChannel(String channel) {
        this.channel = channel;
    }

    public Long getTimestamp() {
        return timestamp;
    }

    public void setTimestamp(Long timestamp) {
        this.timestamp = timestamp;
    }

    public MarketingUserBehavior(Long userId, String behavior, String channel, Long timestamp) {
        this.userId = userId;
        this.behavior = behavior;
        this.channel = channel;
        this.timestamp = timestamp;
    }

    public MarketingUserBehavior() {
    }
}

```
```

public class ChannelPromotionCount {
    private String channel;
    private String behavior;
    private String windowEnd;
    private Long count;

    @Override
    public String toString() {
        return "ChannelPromotionCount{" +
                "channel='" + channel + '\'' +
                ", behavior='" + behavior + '\'' +
                ", windowEnd='" + windowEnd + '\'' +
                ", count=" + count +
                '}';
    }

    public String getChannel() {
        return channel;
    }

    public void setChannel(String channel) {
        this.channel = channel;
    }

    public String getBehavior() {
        return behavior;
    }

    public void setBehavior(String behavior) {
        this.behavior = behavior;
    }

    public String getWindowEnd() {
        return windowEnd;
    }

    public void setWindowEnd(String windowEnd) {
        this.windowEnd = windowEnd;
    }

    public Long getCount() {
        return count;
    }

    public void setCount(Long count) {
        this.count = count;
    }

    public ChannelPromotionCount(String channel, String behavior, String windowEnd, Long count) {
        this.channel = channel;
        this.behavior = behavior;
        this.windowEnd = windowEnd;
        this.count = count;
    }

    public ChannelPromotionCount() {
    }
}

```
```

public class AppMarketingByChannel {
    public static void main(String[] args) throws Exception {
        StreamExecutionEnvironment env = StreamExecutionEnvironment.createLocalEnvironmentWithWebUI(new Configuration());
        //从自定义数据源中读取数据
        SingleOutputStreamOperator<MarketingUserBehavior> operator = env.addSource(new SourceFunction<MarketingUserBehavior>() {
            Boolean flag = true;
            Random random = new Random();
            // 定义用户行为和渠道的范围
            List<String> behaviorList = Arrays.asList("CLICK", "DOWNLOAD", "INSTALL", "UNINSTALL");
            List<String> channelList = Arrays.asList("app store", "wechat", "weibo");

            @Override
            public void run(SourceContext<MarketingUserBehavior> ctx) throws Exception {
                while (flag) {
                    long userid = random.nextLong();
                    String behavior = behaviorList.get(random.nextInt(behaviorList.size()));
                    String channel = channelList.get(random.nextInt(channelList.size()));
                    long timeMillis = System.currentTimeMillis();
                    ctx.collect(new MarketingUserBehavior(userid, behavior, channel, timeMillis));
                    Thread.sleep(101L);
                }
            }

            @Override
            public void cancel() {
                flag = false;
            }
        }).assignTimestampsAndWatermarks(new AscendingTimestampExtractor<MarketingUserBehavior>() {
            @Override
            public long extractAscendingTimestamp(MarketingUserBehavior element) {
                return element.getTimestamp();
            }
        });

        operator.filter(data -> !"UNINSTALL".equals(data.getBehavior()))
                .keyBy("behavior", "channel")
                .timeWindow(Time.minutes(1L), Time.seconds(5L))
                .aggregate(new AggregateFunction<MarketingUserBehavior, Long, Long>() {
                    @Override
                    public Long createAccumulator() {
                        return 0L;
                    }

                    @Override
                    public Long add(MarketingUserBehavior marketingUserBehavior, Long aLong) {
                        return aLong + 1;
                    }

                    @Override
                    public Long getResult(Long aLong) {
                        return aLong;
                    }

                    @Override
                    public Long merge(Long aLong, Long acc1) {
                        return null;
                    }
                }, new ProcessWindowFunction<Long, ChannelPromotionCount, Tuple, TimeWindow>() {
                    @Override
                    public void process(Tuple tuple, Context context, Iterable<Long> elements, Collector<ChannelPromotionCount> out) throws Exception {
                        String channel = tuple.getField(1);
                        String behavior = tuple.getField(0);
                        String windowEnd = new Timestamp(context.window().getEnd()).toString();
                        Long count = elements.iterator().next();
                        out.collect(new ChannelPromotionCount(channel, behavior, windowEnd, count));
                    }
                }).print();

        env.execute("job");

    }
}

```

## 2.广告点击量统计(黑名单过滤)

>思路:
1.对用户的点击事件分析
2.如果某个用户点击次数超过指定次数,那么这个用户就是黑名单用户,使用侧输出流进行报警
3.使用两个状态来实现,一个存储count值,一个用来判断是否是黑名单用户,但是不清空状态数据就会一直增加,使用定时器来定时清空状态的数据(判断是否是第一个数据，如果是的话，注册一个第二天0点的定时器)

pojo
```
AdClickEvent
private Long userId;
private Long adId;
private String province;
private String city;
private Long timestamp;

BlackListUserWarning
private Long userId;
private Long adId;
private String warningMsg;
```

public class AdStatisticsByProvince {

  public static void main(String[] args) throws Exception {
    StreamExecutionEnvironment env = StreamExecutionEnvironment.getExecutionEnvironment();
    env.setParallelism(1);

    // 1. 从文件中读取数据
    URL resource = AdStatisticsByProvince.class.getResource("/AdClickLog.csv");
    DataStream<AdClickEvent> adClickEventDataStream = env.readTextFile(resource.getPath())
      .map(line -> {
        String[] fields = line.split(",");
        return new AdClickEvent(new Long(fields[0]), new Long(fields[1]), fields[2], fields[3], new Long(fields[4]));
      })
      .assignTimestampsAndWatermarks(new AssignerWithPeriodicWatermarksAdapter.Strategy<>(
        new BoundedOutOfOrdernessTimestampExtractor<AdClickEvent>(Time.of(200, TimeUnit.MILLISECONDS)) {
          @Override
          public long extractTimestamp(AdClickEvent element) {
            return element.getTimestamp() * 1000L;
          }
        }
      ));

    // 2. 对同一个用户点击同一个广告的行为进行检测报警
    SingleOutputStreamOperator<AdClickEvent> filterAdClickStream = adClickEventDataStream
      .keyBy(new KeySelector<AdClickEvent, Tuple2<Long, Long>>() {
        @Override
        public Tuple2<Long, Long> getKey(AdClickEvent value) throws Exception {
          return new Tuple2<>(value.getUserId(), value.getAdId());
        }
      })
      .process(new FilterBlackListUser(100));

    // 3. 基于省份分组，开窗聚合
    DataStream<AdCountViewByProvince> adCountResultStream = filterAdClickStream
      .keyBy(AdClickEvent::getProvince)
      // 定义滑窗,5min输出一次
      .window(SlidingEventTimeWindows.of(Time.hours(1), Time.minutes(5)))
      .aggregate(new AdCountAgg(), new AdCountResult());

    adCountResultStream.print();
    filterAdClickStream
      .getSideOutput(new OutputTag<BlackListUserWarning>("blacklist"){})
      .print("blacklist-user");

    env.execute("ad count by province job");
  }

  public static class AdCountAgg implements AggregateFunction<AdClickEvent, Long, Long> {

    @Override
    public Long createAccumulator() {
      return 0L;
    }

    @Override
    public Long add(AdClickEvent value, Long accumulator) {
      return accumulator + 1;
    }

    @Override
    public Long getResult(Long accumulator) {
      return accumulator;
    }

    @Override
    public Long merge(Long a, Long b) {
      return a + b;
    }
  }

  public static class AdCountResult implements WindowFunction<Long, AdCountViewByProvince, String, TimeWindow> {

    @Override
    public void apply(String province, TimeWindow window, Iterable<Long> input, Collector<AdCountViewByProvince> out) throws Exception {
      String windowEnd = new Timestamp(window.getEnd()).toString();
      Long count = input.iterator().next();
      out.collect(new AdCountViewByProvince(province, windowEnd, count));
    }
  }

  // 实现自定义处理函数
  public static class FilterBlackListUser extends KeyedProcessFunction<Tuple2<Long, Long>, AdClickEvent, AdClickEvent> {

    // 定义属性：点击次数上线
    private Integer countUpperBound;

    public FilterBlackListUser(Integer countUpperBound) {
      this.countUpperBound = countUpperBound;
    }

    // 定义状态，保存当前用户对某一广告的点击次数
    ValueState<Long> countState;
    // 定义一个标志状态，保存当前用户是否已经被发送到了黑名单里
    ValueState<Boolean> isSentState;

    @Override
    public void open(Configuration parameters) throws Exception {
      countState = getRuntimeContext().getState(new ValueStateDescriptor<Long>("ad-count", Long.class));
      isSentState = getRuntimeContext().getState(new ValueStateDescriptor<Boolean>("is-sent", Boolean.class));
    }

    @Override
    public void onTimer(long timestamp, OnTimerContext ctx, Collector<AdClickEvent> out) throws Exception {
      // 清空所有状态
      countState.clear();
      isSentState.clear();
    }

    @Override
    public void processElement(AdClickEvent value, Context ctx, Collector<AdClickEvent> out) throws Exception {
      // 判断当前用户对同一广告的点击次数，如果不够上限，该count加1正常输出；
      // 如果到达上限，直接过滤掉，并侧输出流输出黑名单报警

      // 首先获取当前count值
      Long curCount = countState.value();

      Boolean isSent = isSentState.value();

      if(null == curCount){
        curCount = 0L;
      }

      if(null == isSent){
        isSent = false;
      }

      // 1. 判断是否是第一个数据，如果是的话，注册一个第二天0点的定时器
      if (curCount == 0) {
        long ts = ctx.timerService().currentProcessingTime();
        long fixedTime = DateUtils.addDays(new Date(ts), 1).getTime();
        ctx.timerService().registerProcessingTimeTimer(fixedTime);
      }

      // 2. 判断是否报警
      if (curCount >= countUpperBound) {
        // 判断是否输出到黑名单过，如果没有的话就输出到侧输出流
        if (!isSent) {
          isSentState.update(true);
          ctx.output(new OutputTag<BlackListUserWarning>("blacklist"){},
                     new BlackListUserWarning(value.getUserId(), value.getAdId(), "click over " + countUpperBound + "times."));
        }
        // 不再进行下面操作
        return;
      }

      // 如果没有返回，点击次数加1，更新状态，正常输出当前数据到主流
      countState.update(curCount + 1);
      out.collect(value);
    }

  }
}

# 电商用户行为分析（三）：恶意登录、订单超时与实时对账

> CEP 识别恶意登录、状态 + 定时器处理订单超时，以及两条流的实时对账。

## 1.恶意登录

>用户在短时间内频繁登录失败，有程序恶意攻击的可能
同一用户（可以是不同IP）在2秒内连续两次登录失败，需要报警
```
LoginEvent
private Long userId;
private String ip;
private String loginState;
private Long timestamp;

LoginFailWarning
private Long userId;
private Long firstFailTime;
private Long lastFailTime;
private String warningMsg;
```
定时器,问题时效性不强

public class LoginFail {
  public static void main(String[] args) throws Exception {
    StreamExecutionEnvironment env = StreamExecutionEnvironment.getExecutionEnvironment();
    env.setParallelism(1);

    // 1. 从文件中读取数据
    URL resource = LoginFail.class.getResource("/LoginLog.csv");
    SingleOutputStreamOperator<LoginEvent> loginEventStream = env.readTextFile(resource.getPath())
      .map(line -> {
        String[] fields = line.split(",");
        return new LoginEvent(new Long(fields[0]), fields[1], fields[2], new Long(fields[3]));
      }).assignTimestampsAndWatermarks(new AssignerWithPeriodicWatermarksAdapter.Strategy<>(
      new BoundedOutOfOrdernessTimestampExtractor<LoginEvent>(Time.of(3, TimeUnit.SECONDS)) {
        @Override
        public long extractTimestamp(LoginEvent element) {
          return element.getTimestamp() * 1000L;
        }
      }
    ));
    // 自定义处理函数检测连续登录失败事件
    SingleOutputStreamOperator<LoginFailWarning> warningStream = loginEventStream
      .keyBy(LoginEvent::getUserId)
      .process(new LoginFailDetectWarning(1));

    warningStream.print();

    env.execute("login fail detect job");
  }

  // 实现自定义KeyedProcessFunction
  public static class LoginFailDetectWarning extends KeyedProcessFunction<Long, LoginEvent, LoginFailWarning> {
    // 定义属性，最大连续登录失败次数
    private Integer maxFailTimes;

    // 定义状态：保存2秒内所有的登录失败事件
    ListState<LoginEvent> loginFailEventListState;
    // 定义状态：保存注册的定时器时间戳
    ValueState<Long> timerTsState;

    public LoginFailDetectWarning(Integer maxFailTimes) {
      this.maxFailTimes = maxFailTimes;
    }

    @Override
    public void open(Configuration parameters) throws Exception {
      loginFailEventListState = getRuntimeContext().getListState(new ListStateDescriptor<LoginEvent>("login-fail-list", LoginEvent.class));
      timerTsState = getRuntimeContext().getState(new ValueStateDescriptor<Long>("timer-ts", Long.class));
    }

    @Override
    public void onTimer(long timestamp, OnTimerContext ctx, Collector<LoginFailWarning> out) throws Exception {
      // 定时器触发，说明2秒内没有登录成功，判读ListState中失败的个数
      ArrayList<LoginEvent> loginFailEvents = Lists.newArrayList(loginFailEventListState.get().iterator());
      int failTimes = loginFailEvents.size();

      if (failTimes >= maxFailTimes) {
        // 如果超出设定的最大失败次数，输出报警
        out.collect(new LoginFailWarning(ctx.getCurrentKey(),
                                         loginFailEvents.get(0).getTimestamp(),
                                         loginFailEvents.get(failTimes - 1).getTimestamp(),
                                         "login fail in 2s for " + failTimes + " times"));
      }

      // 清空状态
      loginFailEventListState.clear();
      timerTsState.clear();
    }

    @Override
    public void processElement(LoginEvent value, Context ctx, Collector<LoginFailWarning> out) throws Exception {
      // 判断当前登录事件类型
      if ("fail".equals(value.getLoginState())) {
        // 1. 如果是失败事件，添加到表状态中
        loginFailEventListState.add(value);
        // 如果没有定时器，注册一个2秒之后的定时器
        if (null == timerTsState.value()) {
          long ts = (value.getTimestamp() + 2) * 1000L;
          ctx.timerService().registerEventTimeTimer(ts);
          timerTsState.update(ts);
        } else {
          // 2. 如果是登录成功，删除定时器，清空状态，重新开始
          if (null != timerTsState.value()) {
            ctx.timerService().deleteEventTimeTimer(timerTsState.value());
          }
          loginFailEventListState.clear();
          timerTsState.clear();
        }
      }
    }
  }
}

缺点,如果是乱序数据就会影响结果 ,打乱处理流程
```sql
public class LoginFail {
    /**
     * Created with IntelliJ IDEA.
     * Description:
     * User:
     * Date: 2021-02-17
     * Time: 10:09
     */

    public static void main(String[] args) throws Exception {
        StreamExecutionEnvironment env = StreamExecutionEnvironment.createLocalEnvironmentWithWebUI(new Configuration());
        env.setParallelism(1);
        env.setStreamTimeCharacteristic(TimeCharacteristic.EventTime);
        DataStreamSource<String> source = env.readTextFile("C:\\Users\\hp\\IdeaProjects\\Flink_Java\\src\\main\\resources\\LoginLog.csv");
        SingleOutputStreamOperator<LoginEvent> operator = source.map(new MapFunction<String, LoginEvent>() {
            @Override
            public LoginEvent map(String s) throws Exception {
                String[] split = s.split(",");
                return new LoginEvent(Long.parseLong(split[0]), split[1], split[2], Long.parseLong(split[3]));
            }
        }).assignTimestampsAndWatermarks(new BoundedOutOfOrdernessTimestampExtractor<LoginEvent>(Time.seconds(2L)) {
            @Override
            public long extractTimestamp(LoginEvent element) {
                return element.getTimestamp() * 1000L;
            }
        });

        operator.keyBy(LoginEvent::getUserId)
                .process(new KeyedProcessFunction<Long, LoginEvent, LoginFailWarning>() {
                    ListState<LoginEvent> listState;

                    @Override
                    public void open(Configuration parameters) throws Exception {
                        listState = getRuntimeContext().getListState(new ListStateDescriptor<>("", LoginEvent.class));
                    }

                    @Override
                    public void processElement(LoginEvent value, Context ctx, Collector<LoginFailWarning> out) throws Exception {
                        //方法一,延迟性高,采用来一个就比较
                        if ("fail".equals(value.getLoginState())) {
                            //由于状态中只有一条数据,next比较时间的间隔是否再2秒之内,报警
                            Iterator<LoginEvent> loginEventIterator = listState.get().iterator();
                            if (loginEventIterator.hasNext()) {
                                LoginEvent loginEvent = loginEventIterator.next();
                                //比较时间
                                if (value.getTimestamp() - loginEvent.getTimestamp() <= 2){
                                       out.collect(new LoginFailWarning(value.getUserId(),loginEvent.getTimestamp()
                                                               ,value.getTimestamp(),"fail"));
                                }
                                //把状态给清除了
                                listState.clear();
                                //把最新的数据添加进去
                                listState.add(value);
                            } else {
                                //没有的情形,添加第一条数据
                                listState.add(value);
                            }
                        } else {
                            //登录成功清除状态
                            listState.clear();
                        }

                    }
                }).print();
```
CEP
为什么是这个 Map<String, List<LoginEvent>> pattern?循环模式可能有多个数据
```sql
public class LoginFailWithCep {

  public static void main(String[] args) throws Exception {
    StreamExecutionEnvironment env = StreamExecutionEnvironment.getExecutionEnvironment();
    env.setParallelism(1);

    // 1. 从文件中读取数据
    URL resource = LoginFail.class.getResource("/LoginLog.csv");
    DataStream<LoginEvent> loginEventStream = env.readTextFile(resource.getPath())
      .map(line -> {
        String[] fields = line.split(",");
        return new LoginEvent(new Long(fields[0]), fields[1], fields[2], new Long(fields[3]));
      })
      .assignTimestampsAndWatermarks(new AssignerWithPeriodicWatermarksAdapter.Strategy<>(
        new BoundedOutOfOrdernessTimestampExtractor<LoginEvent>(Time.of(200, TimeUnit.MILLISECONDS)) {
          @Override
          public long extractTimestamp(LoginEvent element) {
            return element.getTimestamp() * 1000L;
          }
        }
      ));

    // 1. 定义一个匹配模式
    // firstFail -> secondFail, within 2s
    Pattern<LoginEvent, LoginEvent> loginFailPattern = Pattern
      .<LoginEvent>begin("firstFail").where(new SimpleCondition<LoginEvent>() {
      @Override
      public boolean filter(LoginEvent value) throws Exception {
        return "fail".equals(value.getLoginState());
      }
    })
      .next("secondFail").where(new SimpleCondition<LoginEvent>() {
      @Override
      public boolean filter(LoginEvent value) throws Exception {
        return "fail".equals(value.getLoginState());
      }
    })
      .within(Time.seconds(2));

    // 2. 将匹配模式应用到数据流上，得到一个pattern stream
    PatternStream<LoginEvent> patternStream = CEP.pattern(loginEventStream.keyBy(LoginEvent::getUserId), loginFailPattern);

    // 3. 检出符合匹配条件的复杂事件，进行转换处理，得到报警信息
    SingleOutputStreamOperator<LoginFailWarning> warningStream = patternStream.select(new LoginFailMatchDetectWarning());

    warningStream.print();

    env.execute("login fail detect with cep job");
  }

  // 实现自定义的PatternSelectFunction
  public static class LoginFailMatchDetectWarning implements PatternSelectFunction<LoginEvent, LoginFailWarning> {
    @Override
    public LoginFailWarning select(Map<String, List<LoginEvent>> pattern) throws Exception {
      LoginEvent firstFailEvent = pattern.get("firstFail").iterator().next();
      LoginEvent lastFailEvent = pattern.get("secondFail").get(0);
      return new LoginFailWarning(firstFailEvent.getUserId(), firstFailEvent.getTimestamp(), lastFailEvent.getTimestamp(), "login fail 2 times");
    }
  }
}
```
循环模式改进
```sql
public class LoginFailWithCep {

  public static void main(String[] args) throws Exception {
    StreamExecutionEnvironment env = StreamExecutionEnvironment.getExecutionEnvironment();
    env.setParallelism(1);

    // 1. 从文件中读取数据
    URL resource = LoginFail.class.getResource("/LoginLog.csv");
    DataStream<LoginEvent> loginEventStream = env.readTextFile(resource.getPath())
      .map(line -> {
        String[] fields = line.split(",");
        return new LoginEvent(new Long(fields[0]), fields[1], fields[2], new Long(fields[3]));
      })
      .assignTimestampsAndWatermarks(new AssignerWithPeriodicWatermarksAdapter.Strategy<>(
        new BoundedOutOfOrdernessTimestampExtractor<LoginEvent>(Time.of(200, TimeUnit.MILLISECONDS)) {
          @Override
          public long extractTimestamp(LoginEvent element) {
            return element.getTimestamp() * 1000L;
          }
        }
      ));

    // 1. 定义一个匹配模式
    // firstFail -> secondFail, within 2s
    Pattern<LoginEvent, LoginEvent> loginFailPattern = Pattern
      .<LoginEvent>begin("failEvents").where(new SimpleCondition<LoginEvent>() {
      @Override
      public boolean filter(LoginEvent value) throws Exception {
        return "fail".equals(value.getLoginState());
      }
    }).times(3).consecutive()
      .within(Time.seconds(5));

    // 2. 将匹配模式应用到数据流上，得到一个pattern stream
    PatternStream<LoginEvent> patternStream = CEP.pattern(loginEventStream.keyBy(LoginEvent::getUserId), loginFailPattern);

    // 3. 检出符合匹配条件的复杂事件，进行转换处理，得到报警信息
    SingleOutputStreamOperator<LoginFailWarning> warningStream = patternStream.select(new LoginFailMatchDetectWarning());

    warningStream.print();

    env.execute("login fail detect with cep job");
  }

  // 实现自定义的PatternSelectFunction
  public static class LoginFailMatchDetectWarning implements PatternSelectFunction<LoginEvent, LoginFailWarning> {
    @Override
    public LoginFailWarning select(Map<String, List<LoginEvent>> pattern) throws Exception {
      LoginEvent firstFailEvent = pattern.get("failEvents").get(0);
      LoginEvent lastFailEvent = pattern.get("failEvents").get(pattern.get("failEvents").size() - 1);
      return new LoginFailWarning(firstFailEvent.getUserId(), firstFailEvent.getTimestamp(), lastFailEvent.getTimestamp(), "login fail " + pattern.get("failEvents").size() + " times");
    }
  }
}
```

## 2.订单超时

>用户下单之后，应设置订单失效事件，以提高用户支付的意愿，并降低系统风险
 用户下单后15分钟未支付，则输出监控信息

```
OrderEvent
private Long orderId;
private String eventType;
private String txId;
private Long timestamp;

OrderResult
private Long orderId;
private String resultState;

ReceiptEvent
private String txId;
private String payChannel;
private Long timestamp;
```
```sql
public class OrderPayTimeout {
  public static void main(String[] args) throws Exception {
    StreamExecutionEnvironment env = StreamExecutionEnvironment.getExecutionEnvironment();
    env.setParallelism(1);

    // 读取数据并转换成POJO类型
    URL resource = OrderPayTimeout.class.getResource("/OrderLog.csv");
    DataStream<OrderEvent> orderEventDataStream = env.readTextFile(resource.getPath())
      .map(line -> {
        String[] fields = line.split(",");
        return new OrderEvent(new Long(fields[0]), fields[1], fields[2], new Long(fields[3]));
      }).assignTimestampsAndWatermarks(new AssignerWithPeriodicWatermarksAdapter.Strategy<>(
      new BoundedOutOfOrdernessTimestampExtractor<OrderEvent>(Time.of(200, TimeUnit.MILLISECONDS)) {
        @Override
        public long extractTimestamp(OrderEvent element) {
          return element.getTimestamp() * 1000L;
        }
      }
    ));

    // 1. 定义一个待时间限制的模式
    Pattern<OrderEvent, OrderEvent> orderPayPattern = Pattern.<OrderEvent>begin("create").where(new SimpleCondition<OrderEvent>() {
      @Override
      public boolean filter(OrderEvent value) throws Exception {
        return "create".equals(value.getEventType());
      }
    })
      .followedBy("pay").where(new SimpleCondition<OrderEvent>() {
      @Override
      public boolean filter(OrderEvent value) throws Exception {
        return "pay".equals(value.getEventType());
      }
    })
      .within(Time.minutes(5));

    // 2. 定义侧输出流标签，用来表示超时事件
    OutputTag<OrderResult> orderTimeoutTag = new OutputTag<OrderResult>("order-timeout") {
    };

    // 3. 将pattern应用到输入数据上，得到pattern stream
    PatternStream<OrderEvent> patternStream = CEP.pattern(orderEventDataStream.keyBy(OrderEvent::getOrderId), orderPayPattern);

    // 4. 调用select方法，实现对匹配复杂事件和超时复杂事件的提取和处理
    SingleOutputStreamOperator<OrderResult> resultStream = patternStream
      .select(orderTimeoutTag, new OrderTimeoutSelect(), new OrderPaySelect());

    resultStream.print("payed normally");
    resultStream.getSideOutput(orderTimeoutTag).print("timeout");

    env.execute("order timeout detect job");

  }

  // 实现自定义的超时事件处理函数
  public static class OrderTimeoutSelect implements PatternTimeoutFunction<OrderEvent, OrderResult> {

    @Override
    public OrderResult timeout(Map<String, List<OrderEvent>> pattern, long timeoutTimestamp) throws Exception {
      Long timeoutOrderId = pattern.get("create").iterator().next().getOrderId();
      return new OrderResult(timeoutOrderId, "timeout " + timeoutTimestamp);
    }
  }

  // 实现自定义的正常匹配事件处理函数
  public static class OrderPaySelect implements PatternSelectFunction<OrderEvent, OrderResult> {
    @Override
    public OrderResult select(Map<String, List<OrderEvent>> pattern) throws Exception {
      Long payedOrderId = pattern.get("pay").iterator().next().getOrderId();
      return new OrderResult(payedOrderId, "payed");
    }
  }
}
```

public class OrderTimeoutWithoutCep {

  // 定义超时事件的侧输出流标签
  private final static OutputTag<OrderResult> orderTimeoutTag = new OutputTag<OrderResult>("order-timeout") {
  };

  public static void main(String[] args) throws Exception {
    StreamExecutionEnvironment env = StreamExecutionEnvironment.getExecutionEnvironment();
    env.setParallelism(1);

    // 读取数据并转换成POJO类型
    URL resource = OrderPayTimeout.class.getResource("/OrderLog.csv");
    DataStream<OrderEvent> orderEventDataStream = env.readTextFile(resource.getPath())
      .map(line -> {
        String[] fields = line.split(",");
        return new OrderEvent(new Long(fields[0]), fields[1], fields[2], new Long(fields[3]));
      }).assignTimestampsAndWatermarks(new AssignerWithPeriodicWatermarksAdapter.Strategy<>(
      new BoundedOutOfOrdernessTimestampExtractor<OrderEvent>(Time.of(200, TimeUnit.MILLISECONDS)) {
        @Override
        public long extractTimestamp(OrderEvent element) {
          return element.getTimestamp() * 1000L;
        }
      }
    ));

    // 定义自定义处理函数，主流输出正常匹配订单事件，侧输出流输出超时报警事件
    SingleOutputStreamOperator<OrderResult> resultStream = orderEventDataStream.keyBy(OrderEvent::getOrderId)
      .process(new OrderPayMatchDetect());

    resultStream.print("pay normally");
    resultStream.getSideOutput(orderTimeoutTag).print("timeout");

    env.execute("order timeout detect without cep job");
  }

  public static class OrderPayMatchDetect extends KeyedProcessFunction<Long, OrderEvent, OrderResult> {
    // 定义状态，保存之前点单是否已经来过create、pay的事件
    ValueState<Boolean> isPayedState;
    ValueState<Boolean> isCreatedState;
    // 定义状态，保存定时器时间戳
    ValueState<Long> timerTsState;

    @Override
    public void open(Configuration parameters) throws Exception {
      isPayedState = getRuntimeContext().getState(new ValueStateDescriptor<Boolean>("is-payed", Boolean.class, false));
      isCreatedState = getRuntimeContext().getState(new ValueStateDescriptor<Boolean>("is-created", Boolean.class, false));
      timerTsState = getRuntimeContext().getState(new ValueStateDescriptor<Long>("timer-ts", Long.class));
    }

    @Override
    public void processElement(OrderEvent value, Context ctx, Collector<OrderResult> out) throws Exception {
      // 先获取当前状态
      Boolean isPayed = isPayedState.value();
      Boolean isCreated = isCreatedState.value();
      Long timerTs = timerTsState.value();

      // 判断当前事件类型
      if ("create".equals(value.getEventType())) {
        // 1. 如果来的是create，要判断是否支付过
        if (isPayed) {
          // 1.1 如果已经正常支付，输出正常匹配结果
          out.collect(new OrderResult(value.getOrderId(), "payed successfully"));
          // 清空状态，删除定时器
          isCreatedState.clear();
          isPayedState.clear();
          timerTsState.clear();
          ctx.timerService().deleteEventTimeTimer(timerTs);
        } else {
          // 1.2 如果没有支付过，注册15分钟后的定时器，开始等待支付事件
          Long ts = (value.getTimestamp() + 15 * 60) * 1000L;
          ctx.timerService().registerEventTimeTimer(ts);
          // 更新状态
          timerTsState.update(ts);
          isCreatedState.update(true);
        }
      } else if ("pay".equals(value.getEventType())) {
        // 2. 如果来的是pay，要判断是否有下单事件来过
        if (isCreated) {
          // 2.1 已经有过下单事件，要继续判断支付的时间戳是否超过15分钟
          if (value.getTimestamp() * 1000L < timerTs) {
            // 2.1.1 在15分钟内，没有超时，正常匹配输出
            out.collect(new OrderResult(value.getOrderId(), "payed successfully"));
          } else {
            // 2.1.2 已经超时，输出侧输出流报警
            ctx.output(orderTimeoutTag, new OrderResult(value.getOrderId(), "payed but already timeout"));
          }
          // 统一清空状态
          isCreatedState.clear();
          isPayedState.clear();
          timerTsState.clear();
          ctx.timerService().deleteEventTimeTimer(timerTs);
        } else {
          // 2.2 没有下单事件，乱序，注册一个定时器，等待下单事件
          ctx.timerService().registerEventTimeTimer(value.getTimestamp() * 1000L);
          // 更新状态
          timerTsState.update(value.getTimestamp() * 1000L);
          isPayedState.update(true);
        }
      }
    }

    @Override
    public void onTimer(long timestamp, OnTimerContext ctx, Collector<OrderResult> out) throws Exception {
      // 定时器触发，说明一定有一个事件没来
      if (isPayedState.value()) {
        // 如果pay来了，说明create没来
        ctx.output(orderTimeoutTag, new OrderResult(ctx.getCurrentKey(), "payed but not found created log"));
      } else {
        // 如果pay没来，支付超时
        ctx.output(orderTimeoutTag, new OrderResult(ctx.getCurrentKey(), "timeout"));
      }
      // 清空状态
      isCreatedState.clear();
      isPayedState.clear();
      timerTsState.clear();
    }
  }
}

## 3.实时对账

>用户下单并支付之后，应查询到账信息，进行实时对帐
如果有不匹配的支付信息或者到账信息，输出提示信息

```
ReceiptEvent

private String txId;
private String payChannel;
private Long timestamp;
```

public class TxPayMatch {

  // 定义侧输出流标签
  private final static OutputTag<OrderEvent> unmatchedPays = new OutputTag<OrderEvent>("unmatched-pays"){};
  private final static OutputTag<ReceiptEvent> unmatchedReceipts = new OutputTag<ReceiptEvent>("unmatched-receipts"){};

  public static void main(String[] args) throws Exception {
    StreamExecutionEnvironment env = StreamExecutionEnvironment.getExecutionEnvironment();
    env.setParallelism(1);

    // 读取数据并转换成POJO类型
    // 读取订单支付事件数据
    URL orderResource = TxPayMatch.class.getResource("/OrderLog.csv");
    DataStream<OrderEvent> orderEventStream = env.readTextFile(orderResource.getPath())
      .map(line -> {
        String[] fields = line.split(",");
        return new OrderEvent(new Long(fields[0]), fields[1], fields[2], new Long(fields[3]));
      })
      .assignTimestampsAndWatermarks(new AssignerWithPeriodicWatermarksAdapter.Strategy<>(
        new BoundedOutOfOrdernessTimestampExtractor<OrderEvent>(Time.of(200, TimeUnit.MILLISECONDS)) {
          @Override
          public long extractTimestamp(OrderEvent element) {
            return element.getTimestamp() * 1000L;
          }
        }
      ))
      // 交易id不为空，必须是pay事件
      .filter(data -> !"".equals(data.getTxId()));

    // 读取到账事件数据
    URL receiptResource = TxPayMatch.class.getResource("/ReceiptLog.csv");
    SingleOutputStreamOperator<ReceiptEvent> receiptEventStream = env.readTextFile(receiptResource.getPath())
      .map(line -> {
        String[] fields = line.split(",");
        return new ReceiptEvent(fields[0], fields[1], new Long(fields[2]));
      })
      .assignTimestampsAndWatermarks(new AssignerWithPeriodicWatermarksAdapter.Strategy<>(
        new BoundedOutOfOrdernessTimestampExtractor<ReceiptEvent>(Time.of(200, TimeUnit.MILLISECONDS)) {
          @Override
          public long extractTimestamp(ReceiptEvent element) {
            return element.getTimestamp() * 1000L;
          }
        }
      ));

    // 将两条流进行连接合并，进行匹配处理，不匹配的事件输出到侧输出流
    SingleOutputStreamOperator<Tuple2<OrderEvent, ReceiptEvent>> resultStream = orderEventStream.keyBy(OrderEvent::getTxId)
      .connect(receiptEventStream.keyBy(ReceiptEvent::getTxId))
      .process(new TxPayMatchDetect());

    resultStream.print("matched-pays");
    resultStream.getSideOutput(unmatchedPays).print("unmatched-pays");
    resultStream.getSideOutput(unmatchedReceipts).print("unmatched-receipts");

    env.execute("tx match detect job");
  }

  // 实现自定义CoProcessFunction
  public static class TxPayMatchDetect extends CoProcessFunction<OrderEvent, ReceiptEvent, Tuple2<OrderEvent, ReceiptEvent>> {
    // 定义状态，保存当前已经到来的订单支付事件和到账时间
    ValueState<OrderEvent> payState;
    ValueState<ReceiptEvent> receiptState;

    @Override
    public void open(Configuration parameters) throws Exception {
      payState = getRuntimeContext().getState(new ValueStateDescriptor<OrderEvent>("pay", OrderEvent.class));
      receiptState = getRuntimeContext().getState(new ValueStateDescriptor<ReceiptEvent>("receipt", ReceiptEvent.class));
    }

    @Override
    public void processElement1(OrderEvent pay, Context ctx, Collector<Tuple2<OrderEvent, ReceiptEvent>> out) throws Exception {
      // 订单支付事件来了，判断是否已经有对应的到账事件
      ReceiptEvent receipt = receiptState.value();
      if( receipt != null ){
        // 如果receipt不为空，说明到账事件已经来过，输出匹配事件，清空状态
        out.collect( new Tuple2<>(pay, receipt) );
        payState.clear();
        receiptState.clear();
      } else {
        // 如果receipt没来，注册一个定时器，开始等待
        ctx.timerService().registerEventTimeTimer( (pay.getTimestamp() + 5) * 1000L );    // 等待5秒钟，具体要看数据
        // 更新状态
        payState.update(pay);
      }
    }

    @Override
    public void processElement2(ReceiptEvent receipt, Context ctx, Collector<Tuple2<OrderEvent, ReceiptEvent>> out) throws Exception {
      // 到账事件来了，判断是否已经有对应的支付事件
      OrderEvent pay = payState.value();
      if( pay != null ){
        // 如果pay不为空，说明支付事件已经来过，输出匹配事件，清空状态
        out.collect( new Tuple2<>(pay, receipt) );
        payState.clear();
        receiptState.clear();
      } else {
        // 如果pay没来，注册一个定时器，开始等待
        ctx.timerService().registerEventTimeTimer( (receipt.getTimestamp() + 3) * 1000L );    // 等待3秒钟，具体要看数据
        // 更新状态
        receiptState.update(receipt);
      }
    }

    @Override
    public void onTimer(long timestamp, OnTimerContext ctx, Collector<Tuple2<OrderEvent, ReceiptEvent>> out) throws Exception {
      // 定时器触发，有可能是有一个事件没来，不匹配，也有可能是都来过了，已经输出并清空状态
      // 判断哪个不为空，那么另一个就没来
      if( payState.value() != null ){
        ctx.output(unmatchedPays, payState.value());
      }
      if( receiptState.value() != null ){
        ctx.output(unmatchedReceipts, receiptState.value());
      }
      // 清空状态
      payState.clear();
      receiptState.clear();
    }
  }
}

只能获得正常匹配的结果，不能获得未匹配成功的记录,未匹配成功的到数据库中取查找进行匹配
```sql
public class TxPayMatchByJoin {

  public static void main(String[] args) throws Exception {
    StreamExecutionEnvironment env = StreamExecutionEnvironment.getExecutionEnvironment();
    env.setStreamTimeCharacteristic(TimeCharacteristic.EventTime);
    env.setParallelism(1);

    // 读取数据并转换成POJO类型
    // 读取订单支付事件数据
    URL orderResource = TxPayMatch.class.getResource("/OrderLog.csv");
    DataStream<OrderEvent> orderEventStream = env.readTextFile(orderResource.getPath())
      .map(line -> {
        String[] fields = line.split(",");
        return new OrderEvent(new Long(fields[0]), fields[1], fields[2], new Long(fields[3]));
      })
      .assignTimestampsAndWatermarks(new AssignerWithPeriodicWatermarksAdapter.Strategy<>(
        new BoundedOutOfOrdernessTimestampExtractor<OrderEvent>(Time.of(200, TimeUnit.MILLISECONDS)) {
          @Override
          public long extractTimestamp(OrderEvent element) {
            return element.getTimestamp() * 1000L;
          }
        }
      ))
      // 交易id不为空，必须是pay事件
      .filter(data -> !"".equals(data.getTxId()));

    // 读取到账事件数据
    URL receiptResource = TxPayMatch.class.getResource("/ReceiptLog.csv");
    SingleOutputStreamOperator<ReceiptEvent> receiptEventStream = env.readTextFile(receiptResource.getPath())
      .map(line -> {
        String[] fields = line.split(",");
        return new ReceiptEvent(fields[0], fields[1], new Long(fields[2]));
      })
      .assignTimestampsAndWatermarks(new AssignerWithPeriodicWatermarksAdapter.Strategy<>(
        new BoundedOutOfOrdernessTimestampExtractor<ReceiptEvent>(Time.of(200, TimeUnit.MILLISECONDS)) {
          @Override
          public long extractTimestamp(ReceiptEvent element) {
            return element.getTimestamp() * 1000L;
          }
        }
      ));

    // 区间连接两条流，得到匹配的数据
    SingleOutputStreamOperator<Tuple2<OrderEvent, ReceiptEvent>> resultStream = orderEventStream
      .keyBy(OrderEvent::getTxId)
      .intervalJoin(receiptEventStream.keyBy(ReceiptEvent::getTxId))
      .between(Time.seconds(-3), Time.seconds(5))    // -3，5 区间范围
      .process(new TxPayMatchDetectByJoin());

    resultStream.print();

    env.execute("tx pay match by join job");
  }

  // 实现自定义ProcessJoinFunction
  public static class TxPayMatchDetectByJoin extends ProcessJoinFunction<OrderEvent, ReceiptEvent, Tuple2<OrderEvent, ReceiptEvent>> {
    @Override
    public void processElement(OrderEvent left, ReceiptEvent right, Context ctx, Collector<Tuple2<OrderEvent, ReceiptEvent>> out) throws Exception {
      out.collect(new Tuple2<>(left, right));
    }
  }
}
```
