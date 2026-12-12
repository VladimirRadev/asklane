# Day-1 gate: hold invoices on fnn v0.10.1, CKB testnet, 12 Dec 2026

Raw JSON-RPC transcript of the two tests that decided the design (script: hold-test.sh in this folder).
Test (a) hold then settle_invoice -> payer Success. Test (b) hold then cancel_invoice -> payer Failed (InvoiceCancelled), held TLC released.
Times are UTC. Nodes: host 038af85f…151958 (RPC 8227), fans 028af9a8…d068b5 (RPC 8237); channel 0x85ed6319…4653b0.

### 2026-12-12T02:21:19.519Z fans connect_peer
```
request params: {"address":"/ip4/127.0.0.1/tcp/8228/p2p/QmeQUfRvpfN3piE2RBYH5LpvZ546SLNnP2xwTTdmQuaXvk"}
{
    "jsonrpc": "2.0",
    "id": 1,
    "result": null
}
```
### 2026-12-12T02:21:29.938Z fans open_channel
```
request params: {"pubkey":"038af85f61db1445bf307f9ee1c30cc3aa3ae4a70285a8d501869e2ccd35151958","funding_amount":"0x2e90edd000","public":true}
{
    "jsonrpc": "2.0",
    "id": 1,
    "result": {
        "temporary_channel_id": "0xc09c195e775c95eb52710931082eccb47090af8efb69b14fa7982e77843438b9"
    }
}
```
### 2026-12-12T02:24:36.948Z fans list_channels
```
request params: {}
{
    "jsonrpc": "2.0",
    "id": 1,
    "result": {
        "channels": [
            {
                "channel_id": "0x85ed63192e336c78759209fbe864eec87df361c5debb076856405a915c4653b0",
                "is_public": true,
                "is_acceptor": false,
                "is_one_way": false,
                "channel_outpoint": "0xc0e68580373ded52526c152bf5f5cdf9f8651ed80c53172437e2929c278fab3b00000000",
                "pubkey": "038af85f61db1445bf307f9ee1c30cc3aa3ae4a70285a8d501869e2ccd35151958",
                "funding_udt_type_script": null,
                "state": {
                    "state_name": "ChannelReady"
                },
                "local_balance": "0x2c3ce1ec00",
                "offered_tlc_balance": "0x0",
                "remote_balance": "0x0",
                "received_tlc_balance": "0x0",
                "pending_tlcs": [],
                "latest_commitment_transaction_hash": "0x30be9cac7aabfe42b2671a9e3fa2d5b42cb63af1c38e7def72532f6e849bfdc1",
                "created_at": "0x1a2680e2f9e",
                "enabled": true,
                "tlc_expiry_delta": "0xdbba00",
                "tlc_fee_proportional_millionths": "0x3e8",
                "shutdown_transaction_hash": null,
                "failure_detail": null
            }
        ]
    }
}
```
## 2026-12-12T02:25:03Z hold-test settle  payment_hash=0x0551551858f59b4db4e95c6504d246997d65448c9629a1c1142ab980dedfeb25
### 2026-12-12T02:25:03.799Z host new_invoice
```
request params: {"amount":"0x3b9aca00","currency":"Fibt","description":"gate test settle","payment_hash":"0x0551551858f59b4db4e95c6504d246997d65448c9629a1c1142ab980dedfeb25","hash_algorithm":"sha256","expiry":"0xe10","final_expiry_delta":"0x36ee800"}
{
    "jsonrpc": "2.0",
    "id": 1,
    "result": {
        "invoice_address": "fibt10000000001pc5av2wesezgfw0pnm6vk20j4sv2gxarlfe7v0yxnd0r86zznf9vls0eq6axu0ggzjxrcv2e6erpskvp2xgj0m28egwjqwctrvz85nj0z757asg9whdt0s9swmmfep08n7wf97u30t5pgmldc4yc3e5cjtvq5mzclrhcxfgd7q8jccy47esxqxrns5ycf2nult56qnrdpj8uav6nx3993wz2zh8nlqpqg57gszg5eux2fq9emx2qq0dlgc8zsmshy8e93rm3stmdea47p7pg946cxkctkusfr9mu5jvnx0vm3y208m5f3vm9es78qy2xa4lngwzsgrvxgz98gmjlemnlr6wsq4f84yu",
        "invoice": {
            "currency": "Fibt",
            "amount": "0x3b9aca00",
            "signature": "0f0d1f08180702101b10170407190511031b11100b1b0d191d151e011e010805151a180616180b161c100903051b1c14120c13060f0c1b11040a0f071b1409110c1b0519101e0700040a061d151f13080e021008030c0608020507081b121f191b131f031a0e1000",
            "data": {
                "timestamp": "0x1a26811732a",
                "payment_hash": "0x0551551858f59b4db4e95c6504d246997d65448c9629a1c1142ab980dedfeb25",
                "attrs": [
                    {
                        "description": "gate test settle"
                    },
                    {
                        "expiry_time": "0xe10"
                    },
                    {
                        "final_htlc_minimum_expiry_delta": "0x36ee800"
                    },
                    {
                        "hash_algorithm": "sha256"
                    },
                    {
                        "payee_public_key": "038af85f61db1445bf307f9ee1c30cc3aa3ae4a70285a8d501869e2ccd35151958"
                    }
                ]
            }
        }
    }
}
```
### 2026-12-12T02:25:03.963Z fans send_payment
```
request params: {"invoice":"fibt10000000001pc5av2wesezgfw0pnm6vk20j4sv2gxarlfe7v0yxnd0r86zznf9vls0eq6axu0ggzjxrcv2e6erpskvp2xgj0m28egwjqwctrvz85nj0z757asg9whdt0s9swmmfep08n7wf97u30t5pgmldc4yc3e5cjtvq5mzclrhcxfgd7q8jccy47esxqxrns5ycf2nult56qnrdpj8uav6nx3993wz2zh8nlqpqg57gszg5eux2fq9emx2qq0dlgc8zsmshy8e93rm3stmdea47p7pg946cxkctkusfr9mu5jvnx0vm3y208m5f3vm9es78qy2xa4lngwzsgrvxgz98gmjlemnlr6wsq4f84yu"}
{
    "jsonrpc": "2.0",
    "id": 1,
    "result": {
        "payment_hash": "0x0551551858f59b4db4e95c6504d246997d65448c9629a1c1142ab980dedfeb25",
        "payment_preimage": null,
        "status": "Created",
        "created_at": "0x1a26811738f",
        "last_updated_at": "0x1a26811738f",
        "failed_error": null,
        "fee": "0x0",
        "custom_records": null
    }
}
```
### 2026-12-12T02:25:04.386Z host get_invoice
```
request params: {"payment_hash":"0x0551551858f59b4db4e95c6504d246997d65448c9629a1c1142ab980dedfeb25"}
{
    "jsonrpc": "2.0",
    "id": 1,
    "result": {
        "invoice_address": "fibt10000000001pc5av2wesezgfw0pnm6vk20j4sv2gxarlfe7v0yxnd0r86zznf9vls0eq6axu0ggzjxrcv2e6erpskvp2xgj0m28egwjqwctrvz85nj0z757asg9whdt0s9swmmfep08n7wf97u30t5pgmldc4yc3e5cjtvq5mzclrhcxfgd7q8jccy47esxqxrns5ycf2nult56qnrdpj8uav6nx3993wz2zh8nlqpqg57gszg5eux2fq9emx2qq0dlgc8zsmshy8e93rm3stmdea47p7pg946cxkctkusfr9mu5jvnx0vm3y208m5f3vm9es78qy2xa4lngwzsgrvxgz98gmjlemnlr6wsq4f84yu",
        "invoice": {
            "currency": "Fibt",
            "amount": "0x3b9aca00",
            "signature": "0f0d1f08180702101b10170407190511031b11100b1b0d191d151e011e010805151a180616180b161c100903051b1c14120c13060f0c1b11040a0f071b1409110c1b0519101e0700040a061d151f13080e021008030c0608020507081b121f191b131f031a0e1000",
            "data": {
                "timestamp": "0x1a26811732a",
                "payment_hash": "0x0551551858f59b4db4e95c6504d246997d65448c9629a1c1142ab980dedfeb25",
                "attrs": [
                    {
                        "description": "gate test settle"
                    },
                    {
                        "expiry_time": "0xe10"
                    },
                    {
                        "final_htlc_minimum_expiry_delta": "0x36ee800"
                    },
                    {
                        "hash_algorithm": "sha256"
                    },
                    {
                        "payee_public_key": "038af85f61db1445bf307f9ee1c30cc3aa3ae4a70285a8d501869e2ccd35151958"
                    }
                ]
            }
        },
        "status": "Received"
    }
}
```
### 2026-12-12T02:25:04.471Z fans get_payment
```
request params: {"payment_hash":"0x0551551858f59b4db4e95c6504d246997d65448c9629a1c1142ab980dedfeb25"}
{
    "jsonrpc": "2.0",
    "id": 1,
    "result": {
        "payment_hash": "0x0551551858f59b4db4e95c6504d246997d65448c9629a1c1142ab980dedfeb25",
        "payment_preimage": null,
        "status": "Inflight",
        "created_at": "0x1a26811738f",
        "last_updated_at": "0x1a26811738f",
        "failed_error": null,
        "fee": "0x0",
        "custom_records": null
    }
}
```
### 2026-12-12T02:25:09.643Z host settle_invoice
```
request params: {"payment_hash":"0x0551551858f59b4db4e95c6504d246997d65448c9629a1c1142ab980dedfeb25","payment_preimage":"0x284c857af1d86bcf8ab0e79a39e2ef32e8d0ca5f98d5dd27fdf432ee3c461acf"}
{
    "jsonrpc": "2.0",
    "id": 1,
    "result": {}
}
```
### 2026-12-12T02:25:09.777Z fans get_payment
```
request params: {"payment_hash":"0x0551551858f59b4db4e95c6504d246997d65448c9629a1c1142ab980dedfeb25"}
{
    "jsonrpc": "2.0",
    "id": 1,
    "result": {
        "payment_hash": "0x0551551858f59b4db4e95c6504d246997d65448c9629a1c1142ab980dedfeb25",
        "payment_preimage": "0x284c857af1d86bcf8ab0e79a39e2ef32e8d0ca5f98d5dd27fdf432ee3c461acf",
        "status": "Success",
        "created_at": "0x1a26811738f",
        "last_updated_at": "0x1a268118a35",
        "failed_error": null,
        "fee": "0x0",
        "custom_records": null
    }
}
```
### 2026-12-12T02:25:09.869Z host get_invoice
```
request params: {"payment_hash":"0x0551551858f59b4db4e95c6504d246997d65448c9629a1c1142ab980dedfeb25"}
{
    "jsonrpc": "2.0",
    "id": 1,
    "result": {
        "invoice_address": "fibt10000000001pc5av2wesezgfw0pnm6vk20j4sv2gxarlfe7v0yxnd0r86zznf9vls0eq6axu0ggzjxrcv2e6erpskvp2xgj0m28egwjqwctrvz85nj0z757asg9whdt0s9swmmfep08n7wf97u30t5pgmldc4yc3e5cjtvq5mzclrhcxfgd7q8jccy47esxqxrns5ycf2nult56qnrdpj8uav6nx3993wz2zh8nlqpqg57gszg5eux2fq9emx2qq0dlgc8zsmshy8e93rm3stmdea47p7pg946cxkctkusfr9mu5jvnx0vm3y208m5f3vm9es78qy2xa4lngwzsgrvxgz98gmjlemnlr6wsq4f84yu",
        "invoice": {
            "currency": "Fibt",
            "amount": "0x3b9aca00",
            "signature": "0f0d1f08180702101b10170407190511031b11100b1b0d191d151e011e010805151a180616180b161c100903051b1c14120c13060f0c1b11040a0f071b1409110c1b0519101e0700040a061d151f13080e021008030c0608020507081b121f191b131f031a0e1000",
            "data": {
                "timestamp": "0x1a26811732a",
                "payment_hash": "0x0551551858f59b4db4e95c6504d246997d65448c9629a1c1142ab980dedfeb25",
                "attrs": [
                    {
                        "description": "gate test settle"
                    },
                    {
                        "expiry_time": "0xe10"
                    },
                    {
                        "final_htlc_minimum_expiry_delta": "0x36ee800"
                    },
                    {
                        "hash_algorithm": "sha256"
                    },
                    {
                        "payee_public_key": "038af85f61db1445bf307f9ee1c30cc3aa3ae4a70285a8d501869e2ccd35151958"
                    }
                ]
            }
        },
        "status": "Paid"
    }
}
```
## 2026-12-12T02:25:14Z hold-test cancel  payment_hash=0xe427f720d3262b84b19534ac4864aec18521ad0a8e2e7a8a833d04e7d8ef8cbe
### 2026-12-12T02:25:14.548Z host new_invoice
```
request params: {"amount":"0x3b9aca00","currency":"Fibt","description":"gate test cancel","payment_hash":"0xe427f720d3262b84b19534ac4864aec18521ad0a8e2e7a8a833d04e7d8ef8cbe","hash_algorithm":"sha256","expiry":"0xe10","final_expiry_delta":"0x36ee800"}
{
    "jsonrpc": "2.0",
    "id": 1,
    "result": {
        "invoice_address": "fibt10000000001pc5av2wesezgfw0pnm6vk8vhvjpl5klfmcpwv09ujj50nm6ksg0fwm59s0xdvwug6x2fkjpumwl5hesf7kelzsamd97epde48jcug8vfw8lq2y86tdyh2h92uc47sdg9yq5rxjv0fdejzzt9vqvwgl8sr4ql3kcc3389fj5pgfp07sl29m2cy464ajwmn5l0pwmwvvh2ksqmlratqezt37yqnugzegmqmu9kgvny73wc53r6r45fpzn24prk9hkyh09w69pa8205g6cse4wgw7307e0dy62pj4q7ncxslhup6vzvpcvf3xdm0wsqq6exaaycf9nqdcqlrzkxlrgsy6uxuw2jqqajarka",
        "invoice": {
            "currency": "Fibt",
            "amount": "0x3b9aca00",
            "signature": "130a1501031605171604170f050e1a05011d070a0f14081a181019150e080e1e110f1e190f0d041a0a011215001e131806101f171c011a0c020c01180c0911060d1b0f0e1000001a19061d1d0418090513000d18001f030216061f030810041a1c061c0e0a120000",
            "data": {
                "timestamp": "0x1a268119d12",
                "payment_hash": "0xe427f720d3262b84b19534ac4864aec18521ad0a8e2e7a8a833d04e7d8ef8cbe",
                "attrs": [
                    {
                        "description": "gate test cancel"
                    },
                    {
                        "expiry_time": "0xe10"
                    },
                    {
                        "final_htlc_minimum_expiry_delta": "0x36ee800"
                    },
                    {
                        "hash_algorithm": "sha256"
                    },
                    {
                        "payee_public_key": "038af85f61db1445bf307f9ee1c30cc3aa3ae4a70285a8d501869e2ccd35151958"
                    }
                ]
            }
        }
    }
}
```
### 2026-12-12T02:25:14.728Z fans send_payment
```
request params: {"invoice":"fibt10000000001pc5av2wesezgfw0pnm6vk8vhvjpl5klfmcpwv09ujj50nm6ksg0fwm59s0xdvwug6x2fkjpumwl5hesf7kelzsamd97epde48jcug8vfw8lq2y86tdyh2h92uc47sdg9yq5rxjv0fdejzzt9vqvwgl8sr4ql3kcc3389fj5pgfp07sl29m2cy464ajwmn5l0pwmwvvh2ksqmlratqezt37yqnugzegmqmu9kgvny73wc53r6r45fpzn24prk9hkyh09w69pa8205g6cse4wgw7307e0dy62pj4q7ncxslhup6vzvpcvf3xdm0wsqq6exaaycf9nqdcqlrzkxlrgsy6uxuw2jqqajarka"}
{
    "jsonrpc": "2.0",
    "id": 1,
    "result": {
        "payment_hash": "0xe427f720d3262b84b19534ac4864aec18521ad0a8e2e7a8a833d04e7d8ef8cbe",
        "payment_preimage": null,
        "status": "Created",
        "created_at": "0x1a268119d8f",
        "last_updated_at": "0x1a268119d8f",
        "failed_error": null,
        "fee": "0x0",
        "custom_records": null
    }
}
```
### 2026-12-12T02:25:14.856Z host get_invoice
```
request params: {"payment_hash":"0xe427f720d3262b84b19534ac4864aec18521ad0a8e2e7a8a833d04e7d8ef8cbe"}
{
    "jsonrpc": "2.0",
    "id": 1,
    "result": {
        "invoice_address": "fibt10000000001pc5av2wesezgfw0pnm6vk8vhvjpl5klfmcpwv09ujj50nm6ksg0fwm59s0xdvwug6x2fkjpumwl5hesf7kelzsamd97epde48jcug8vfw8lq2y86tdyh2h92uc47sdg9yq5rxjv0fdejzzt9vqvwgl8sr4ql3kcc3389fj5pgfp07sl29m2cy464ajwmn5l0pwmwvvh2ksqmlratqezt37yqnugzegmqmu9kgvny73wc53r6r45fpzn24prk9hkyh09w69pa8205g6cse4wgw7307e0dy62pj4q7ncxslhup6vzvpcvf3xdm0wsqq6exaaycf9nqdcqlrzkxlrgsy6uxuw2jqqajarka",
        "invoice": {
            "currency": "Fibt",
            "amount": "0x3b9aca00",
            "signature": "130a1501031605171604170f050e1a05011d070a0f14081a181019150e080e1e110f1e190f0d041a0a011215001e131806101f171c011a0c020c01180c0911060d1b0f0e1000001a19061d1d0418090513000d18001f030216061f030810041a1c061c0e0a120000",
            "data": {
                "timestamp": "0x1a268119d12",
                "payment_hash": "0xe427f720d3262b84b19534ac4864aec18521ad0a8e2e7a8a833d04e7d8ef8cbe",
                "attrs": [
                    {
                        "description": "gate test cancel"
                    },
                    {
                        "expiry_time": "0xe10"
                    },
                    {
                        "final_htlc_minimum_expiry_delta": "0x36ee800"
                    },
                    {
                        "hash_algorithm": "sha256"
                    },
                    {
                        "payee_public_key": "038af85f61db1445bf307f9ee1c30cc3aa3ae4a70285a8d501869e2ccd35151958"
                    }
                ]
            }
        },
        "status": "Received"
    }
}
```
### 2026-12-12T02:25:14.941Z fans get_payment
```
request params: {"payment_hash":"0xe427f720d3262b84b19534ac4864aec18521ad0a8e2e7a8a833d04e7d8ef8cbe"}
{
    "jsonrpc": "2.0",
    "id": 1,
    "result": {
        "payment_hash": "0xe427f720d3262b84b19534ac4864aec18521ad0a8e2e7a8a833d04e7d8ef8cbe",
        "payment_preimage": null,
        "status": "Inflight",
        "created_at": "0x1a268119d8f",
        "last_updated_at": "0x1a268119d8f",
        "failed_error": null,
        "fee": "0x0",
        "custom_records": null
    }
}
```
### 2026-12-12T02:25:20.698Z host cancel_invoice
```
request params: {"payment_hash":"0xe427f720d3262b84b19534ac4864aec18521ad0a8e2e7a8a833d04e7d8ef8cbe"}
{
    "jsonrpc": "2.0",
    "id": 1,
    "result": {
        "invoice_address": "fibt10000000001pc5av2wesezgfw0pnm6vk8vhvjpl5klfmcpwv09ujj50nm6ksg0fwm59s0xdvwug6x2fkjpumwl5hesf7kelzsamd97epde48jcug8vfw8lq2y86tdyh2h92uc47sdg9yq5rxjv0fdejzzt9vqvwgl8sr4ql3kcc3389fj5pgfp07sl29m2cy464ajwmn5l0pwmwvvh2ksqmlratqezt37yqnugzegmqmu9kgvny73wc53r6r45fpzn24prk9hkyh09w69pa8205g6cse4wgw7307e0dy62pj4q7ncxslhup6vzvpcvf3xdm0wsqq6exaaycf9nqdcqlrzkxlrgsy6uxuw2jqqajarka",
        "invoice": {
            "currency": "Fibt",
            "amount": "0x3b9aca00",
            "signature": "130a1501031605171604170f050e1a05011d070a0f14081a181019150e080e1e110f1e190f0d041a0a011215001e131806101f171c011a0c020c01180c0911060d1b0f0e1000001a19061d1d0418090513000d18001f030216061f030810041a1c061c0e0a120000",
            "data": {
                "timestamp": "0x1a268119d12",
                "payment_hash": "0xe427f720d3262b84b19534ac4864aec18521ad0a8e2e7a8a833d04e7d8ef8cbe",
                "attrs": [
                    {
                        "description": "gate test cancel"
                    },
                    {
                        "expiry_time": "0xe10"
                    },
                    {
                        "final_htlc_minimum_expiry_delta": "0x36ee800"
                    },
                    {
                        "hash_algorithm": "sha256"
                    },
                    {
                        "payee_public_key": "038af85f61db1445bf307f9ee1c30cc3aa3ae4a70285a8d501869e2ccd35151958"
                    }
                ]
            }
        },
        "status": "Cancelled"
    }
}
```
### 2026-12-12T02:25:21.125Z fans get_payment
```
request params: {"payment_hash":"0xe427f720d3262b84b19534ac4864aec18521ad0a8e2e7a8a833d04e7d8ef8cbe"}
{
    "jsonrpc": "2.0",
    "id": 1,
    "result": {
        "payment_hash": "0xe427f720d3262b84b19534ac4864aec18521ad0a8e2e7a8a833d04e7d8ef8cbe",
        "payment_preimage": null,
        "status": "Failed",
        "created_at": "0x1a268119d8f",
        "last_updated_at": "0x1a26811b5b4",
        "failed_error": "InvoiceCancelled",
        "fee": "0x0",
        "custom_records": null
    }
}
```
### 2026-12-12T02:25:21.213Z host get_invoice
```
request params: {"payment_hash":"0xe427f720d3262b84b19534ac4864aec18521ad0a8e2e7a8a833d04e7d8ef8cbe"}
{
    "jsonrpc": "2.0",
    "id": 1,
    "result": {
        "invoice_address": "fibt10000000001pc5av2wesezgfw0pnm6vk8vhvjpl5klfmcpwv09ujj50nm6ksg0fwm59s0xdvwug6x2fkjpumwl5hesf7kelzsamd97epde48jcug8vfw8lq2y86tdyh2h92uc47sdg9yq5rxjv0fdejzzt9vqvwgl8sr4ql3kcc3389fj5pgfp07sl29m2cy464ajwmn5l0pwmwvvh2ksqmlratqezt37yqnugzegmqmu9kgvny73wc53r6r45fpzn24prk9hkyh09w69pa8205g6cse4wgw7307e0dy62pj4q7ncxslhup6vzvpcvf3xdm0wsqq6exaaycf9nqdcqlrzkxlrgsy6uxuw2jqqajarka",
        "invoice": {
            "currency": "Fibt",
            "amount": "0x3b9aca00",
            "signature": "130a1501031605171604170f050e1a05011d070a0f14081a181019150e080e1e110f1e190f0d041a0a011215001e131806101f171c011a0c020c01180c0911060d1b0f0e1000001a19061d1d0418090513000d18001f030216061f030810041a1c061c0e0a120000",
            "data": {
                "timestamp": "0x1a268119d12",
                "payment_hash": "0xe427f720d3262b84b19534ac4864aec18521ad0a8e2e7a8a833d04e7d8ef8cbe",
                "attrs": [
                    {
                        "description": "gate test cancel"
                    },
                    {
                        "expiry_time": "0xe10"
                    },
                    {
                        "final_htlc_minimum_expiry_delta": "0x36ee800"
                    },
                    {
                        "hash_algorithm": "sha256"
                    },
                    {
                        "payee_public_key": "038af85f61db1445bf307f9ee1c30cc3aa3ae4a70285a8d501869e2ccd35151958"
                    }
                ]
            }
        },
        "status": "Cancelled"
    }
}
```
