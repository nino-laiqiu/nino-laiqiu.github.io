---
title: "SQL 数仓报表与面试题"
date: 2024-01-01T11:00:00+08:00
permalink: "2024/01/01/SQL-Warehouse-Report"
categories: ["Data Analysis", "SQL"]
tags: ["SQL","Data Warehouse"]
summary: "数仓里的报表实现：同比、环比、分组月度对比，以及快手数仓面试里的写法。"
---
# 报表同比与环比实现

需求和背景:不能直接对外展示具体的值,让客户自己查询同比,所以需要我们直接给同比值

表头:出行时间(天),到达国家,到达省份,到达城市,景区


解决:
我们的报表系统无法直接求取同比值,想到使用自定义SQL,但是要支持选择时间,我要暴露这个字段,无法实现,只能做表了

其实很简单,我需要在select同时暴露当期值和同期值即可,我的做法是采用两段子句join ,在join的条件上限制

```
concat(CAST(CAST(substring(a.d, 1, 4) AS int) - 1 AS string), substring(a.d, 5, 7)) = b.d
```

但是这样写,查询的结果与使用底表查结果数据不一致,后来发现使用了错误的join,如果左边的数据为空,就不会有右边的数据了,这样查询结果就不一致了,所有应该使用 full join ,但是又有问题,我们查询的时候会限制数据不为null,所以在select 上需要作出一层判断:如果a的国家/省份/城市/景点为空,则为b


大致如下:
```sql
SELECT if(a.d IS NULL, concat(CAST(CAST(substring(b.d, 1, 4) AS int) + 1 AS string), substring(b.d, 5, 7)), a.d)
    , '中国' AS country
    , if(a.prov IS NULL, b.prov , a.prov )
    , if(a.city IS NULL, b.city , a.city )
    , if(a.name IS NULL, b.name , a.name )
    , a.persons AS current_persons, b.persons AS pre_persons, a.order_prices AS current_prices, b.order_prices AS pre_prices
FROM (
    SELECT d, prov , city ,  name 
        , SUM(person_num) AS persons, SUM(order_price) AS order_prices
    FROM tabel
    WHERE d >= '2019-01-01'
        AND country= '中国'
        AND prov IS NOT NULL
        AND city IS NOT NULL
        AND name IS NOT NULL
    GROUP BY d, prov , city ,name 
) a
    full JOIN (
        SELECT d, prov , city , name
            , SUM(person_num) AS persons, SUM(order_price) AS order_prices
        FROM tabel
        WHERE d >= '2019-01-01'
            AND country= '中国'
            AND prov IS NOT NULL
            AND city IS NOT NULL
            AND name IS NOT NULL
        GROUP BY d, prov , city , name 
    ) b
    ON a.prov = b.prov 
        AND a.city = b.city 
        AND a.name = b.name 
        AND concat(CAST(CAST(substring(a.d, 1, 4) AS int) - 1 AS string), substring(a.d, 5, 7)) = b.d
```

环比同理在join上改变条件即可

# 分组月度环比与同比

有一个需求是按月份统计环比和同比值,每次都取一遍非常麻烦,同时也容易出错,这里我把要取的数据报表化,这里提供一个模板,这个SQL写了我好久,经过对比数据发现,这样写是没什么问题的,这里提供一些注意事项

1. 同比环比的定义
月份同比计算  (2021-01 - 2020-01) / 2020-01
月份环比计算  (2021-02 - 2021-01) / 2021-01

2. 在计算同比的时候要注意order by要对月份和年份都要排序,原因是lead 中的order by只指定了一个排序规则,这里都要指定,否则会乱序,这个检查了我好久的时间

3. 同比和环比的SQL思路
同比,lead按照业务线分组,之后lead上推度量值,注意要排序使得相同月份,不同年份的数据在一起
环比,这里也是使用lead来上推,这个没什么注意事项

开始的写法,我这里把同比和环比放在一行了,这种写法的缺点就是不够直观
```sql
select 
lag,j_month,basis,relative
FROM
(
SELECT lag, j_month, order_price
    , (order_price - lead_price_basis) * 1.0 / lead_price_basis AS basis
    , relative,
FROM (
    SELECT lag, j_month, order_price, relative
        , lead(order_price, 1, NULL) OVER (PARTITION BY lag ORDER BY substring(j_month, 6, 7) DESC,substring(j_month, 0, 4) desc) AS lead_price_basis
    FROM (
        SELECT lag, j_month, order_price
            , (order_price - lead_price_relative) * 1.0 / lead_price_relative AS relative
        FROM (
            SELECT lag, j_month, order_price
                , lead(order_price, 1, NULL) OVER (PARTITION BY lag ORDER BY j_month DESC) AS lead_price_relative
            FROM (
                SELECT concat(lag_country, bu) AS lag, j_month, order_price
                FROM (
                    SELECT bu
                        , CASE 
                            WHEN to_country_id = 1 THEN '国内'
                            WHEN to_country_id <> 1 THEN '国外'
                        END AS lag_country, substring(d, 0, 7) AS j_month
                        , round(SUM(order_price), 0) AS order_price
                    FROM table
                    WHERE d >= '2019-01-01'
                        AND bu IN ('机票', '酒店', '度假')
                        AND d <> '4000-01-01'
                    GROUP BY bu, substring(d, 0, 7), CASE 
                            WHEN to_country_id = 1 THEN '国内'
                            WHEN to_country_id <> 1 THEN '国外'
                        END
                ) a
                ORDER BY lag, j_month DESC
            ) b
            WHERE lag IS NOT NULL
        ) c
    ) d
) e
) f 
where  substring(j_month,0,4) = '2021'
```

后来使用union all 把同比和环比分开显示,然后使用行转列,就得到了下面的效果图,个人认为是一种非常好的报表展示
![展示效果](/assets/img/SQL-Warehouse-Report-8.webp)

```sql
select
lag,j_lag,
MAX(case when substring(j_month,6,7) = '01' then relative  end ) as m1,
MAX(case when substring(j_month,6,7) = '02' then relative  end ) as m2,
MAX(case when substring(j_month,6,7) = '03' then relative  end ) as m3,
MAX(case when substring(j_month,6,7) = '04' then relative  end ) as m4,
MAX(case when substring(j_month,6,7) = '05' then relative  end ) as m5,
MAX(case when substring(j_month,6,7) = '06' then relative  end ) as m6,
MAX(case when substring(j_month,6,7) = '07' then relative  end ) as m7,
MAX(case when substring(j_month,6,7) = '08' then relative  end ) as m8,
MAX(case when substring(j_month,6,7) = '09' then relative  end ) as m9,
MAX(case when substring(j_month,6,7) = '10' then relative  end ) as m10,
MAX(case when substring(j_month,6,7) = '11' then relative  end ) as m11,
MAX(case when substring(j_month,6,7) = '12' then relative  end ) as m12
from 
(
SELECT lag, '环比' AS j_lag, j_month
    , (order_price - lead_price_relative) * 1.0 / lead_price_relative AS relative
FROM (
    SELECT lag, j_month, order_price
        , lead(order_price, 1, NULL) OVER (PARTITION BY lag ORDER BY j_month DESC) AS lead_price_relative
    FROM (
        SELECT concat(lag_country, bu) AS lag, j_month, order_price
        FROM (
            SELECT bu
                , CASE 
                    WHEN to_country_id = 1 THEN '国内'
                    WHEN to_country_id <> 1 THEN '国外'
                END AS lag_country, substring(d, 0, 7) AS j_month
                , round(SUM(order_price), 0) AS order_price
            FROM table
            WHERE d >= '2019-01-01'
                AND bu IN ('机票', '酒店', '度假')
                AND d <> '4000-01-01'
            GROUP BY bu, substring(d, 0, 7), CASE 
                    WHEN to_country_id = 1 THEN '国内'
                    WHEN to_country_id <> 1 THEN '国外'
                END
        ) a
    ) b
    WHERE lag IS NOT NULL
) c
UNION ALL
(
SELECT lag, '同比' , j_month
    , (order_price - lead_price_basis) * 1.0 / lead_price_basis 
FROM (
    SELECT lag, j_month, order_price
        , lead(order_price, 1, NULL) OVER (PARTITION BY lag ORDER BY substring(j_month, 6, 7) DESC,substring(j_month, 0, 4) desc) AS lead_price_basis
    FROM (
        SELECT concat(lag_country, bu) AS lag, j_month, order_price
        FROM (
            SELECT bu
                , CASE 
                    WHEN to_country_id = 1 THEN '国内'
                    WHEN to_country_id <> 1 THEN '国外'
                END AS lag_country, substring(d, 0, 7) AS j_month
                , round(SUM(order_price), 0) AS order_price
            FROM table
            WHERE d >= '2019-01-01'
                AND bu IN ('机票', '酒店', '度假')
                AND d <> '4000-01-01'
            GROUP BY bu, substring(d, 0, 7), CASE 
                    WHEN to_country_id = 1 THEN '国内'
                    WHEN to_country_id <> 1 THEN '国外'
                END
        ) a
    ) b
    WHERE lag IS NOT NULL
) c
)
) 
WHERE substring(j_month, 0, 4) = '2021'
GROUP by lag,j_lag
order by substring(lag,3,4),substring(lag,0,2),j_lag
```
同时我们要对多月份进行汇总计算同比值,如果在这些报表上直接添加汇总是非常麻烦的,需求也是易变的,这里要对每一年的sum(度量)进行报表化,分业务类型,这个报表是简单的,直接分别统计不同年份,直接 union all ,然后使用行转列转变格式即可,还是非常简单的,我们基于这张表来计算多月份的同比就比较简单了,就不用每次麻烦取数了,这张报表展示如下
![报表的展示](/assets/img/SQL-Warehouse-Report-9.webp)

完成这个需求,我发现SQL的设计同SQL的优化一样重要,如果这个SQL得出的结果不够直观还要二次处理非常低效

# 数仓面试题（快手 2020）

>摘取一些SQL题

### 1.用户登陆日志
app, user_id, datetime
a1,user1,2020-01-01 00:00:00
a2,user2,2020-01-01 00:00:01
a3,user3,2020-01-01 00:00:02
a4,user4,2020-01-01 00:00:03
……
输出每个app下访问次数最多的5个用户

```sql
with x as (
select
app,user_id,count(1) as rn
from
table1 
group by app,user_id
)
select 
t.app,
t.user_id
from 
(
select
app,
user_id,
row_number() over(partition by app order by rn desc) as max_user
from 
x
) as t 
where t.max_user <= 5
```

### 2.认识的组合数
现有城市网吧访问数据，字段：网吧id，访客id（身份证号），上线时间，下线时间
规则1、如果有两个用户在一家网吧的前后上下线时间在10分钟以内，则两人可能认识
规则2、如果这两个用户在三家以上网吧出现【规则1】的情况，则两人一定认识
需求：
该城市上网用户中两人一定认识的组合数

```sql
//自连接
//最初是限制了t0.uid!=t1.uid，这是筛选出同一个网吧不同id的组合，但是这样会有个问题，A-B与B-A实际上是一个意思，却出现了两条。我们只需要一条数据就可以了，能说明A与B是认识的。在这里是取B-A。或者t0.uid<t1.uid也可以的
```
```sql
设表名：table0
字段：wid ， uid ，ontime ，offtime
select
	id,
	count(distinct wid) c
from
	(select
		wid,
		concat(t0.uid,t1.uid) as id
	from
		(select
			wid,
			uid,
			unix_timestamp(ontime,'yyyyMMdd HH:mm:ss') as ontime,
			unix_timestamp(offtime,'yyyyMMdd HH:mm:ss') as offtime
		from 
			table0
		)t0
	join
		(select
			wid,
			uid,
			unix_timestamp(ontime,'yyyyMMdd HH:mm:ss') as ontime,
			unix_timestamp(offtime,'yyyyMMdd HH:mm:ss') as offtime
		from 
			table0
		)t1
	on t0.wid=t1.wid
	    and t0.uid>t1.uid
		and (abs(t0.ontime-t1.ontime)<10*60 or abs(t0.offtime-t1.offtime)<10*60)
		
	)t0
group by 
	id
having
	c>=3
```
方法二,来自王知无大数据(保留答案,这里有个问题就是出现在不同网吧的可能不是同两个人,这里应该要lag用户id进行concat拼接,这里的难点就是排序了,可以在窗口中预先按照uid来排序来避免这个问题)
```sql
select count(uid) as com_cnt
from(
    select uid
          ,count(1) as flag
    from(
        select wid
              ,uid
              ,abs(unix_timestamp(ontime,'yyyy-MM-dd HH:mm:ss')-unix_timestamp(lag(ontime,1,'1970-01-01 08:00:00') over(partition by wid order by ontime),'yyyy-MM-dd HH:mm:ss')) / 60 ontime_diff
              ,abs(unix_timestamp(offtime,'yyyy-MM-dd HH:mm:ss')-unix_timestamp(lag(offtime,1,'1970-01-01 08:00:00') over(partition by wid order by offtime),'yyyy-MM-dd HH:mm:ss')) / 60 offtime_diff
        from table0
    ) m
    where ontime_diff<=10 and offtime_diff<=10
    group by uid
) n
where flag>=3
```
### 3.收入前一万
现在有中国人从1980年到2020年每年每人的收入记录表A如下：
id，year，income
求每年收入前一万的人

```sql
with x as (
select
id,year,income,
row_number() over(partition by year ,substr(income,1,4) order by income desc ) as rn  
from 
table3
where rn <= 10000
) 
select 
t.id,
t.year
from 
(
select
id,year，income,
row_number() over(partition by year order by income desc ) as rm 
from 
x 
where rm <= 10000
) t
```

```
spark中action算子top获取前1万,思想是分治,每个组获取前一万,然后在reduce端汇总
```
