import { defineStore } from 'pinia';
import { ref, watch } from 'vue';
import request from '@/plugin/request';
import type { Account } from '@/types/document';

// define type
type DictItem = {
    type: string;
    label: string;
    value: string;
    sort: number;
    remark: string;
    disabled: boolean;
    [key: string]: any;
}

export const useDictStore = defineStore("dict", () => {
    const dicts = ref<DictItem[]>([]);
    const accounts = ref<Account[]>([]);

    async function fetchAccounts() {
        // /account 是管理员专属接口，非管理员登录时这里必然 403。
        // 它只是「创建人 / 更新人」下拉的便利数据，失败就当没有，不要打扰用户。
        return request({ url: '/account', params: { pageSize: 10000 }, silent: true })
            .then((res: any) => {
                accounts.value = res.items;
                return res.items;
            })
            .catch(() => {
                accounts.value = [];
                return [];
            });
    }

    async function fetchDictionary() {
        return request({url: '/dict'}).then((res: any) => {
            dicts.value = res;
            return res;
        })
    }

    function initValues() {
        fetchAccounts();
        fetchDictionary();
    }

    function getDict(type: string) {
        return dicts.value.filter((item) => item.type === type);
    }

    function getDictLabel(value: string, type?: string) {
        const item = dicts.value.find((item) => item.value === value && (!type || item.type === type));
        return item ? item.label : value;
    }

    function getAccountLabel(value: string) {
        const item = accounts.value.find((item) => item._id === value);
        return item ? item.name || item.username : value;
    }

    function getAccount(value: string) {
        return accounts.value.find((item) => item._id === value);
    }

    return {
        dicts,
        accounts,
        fetchAccounts,
        fetchDictionary,
        initValues,
        getDict,
        getDictLabel,
        getAccountLabel,
        getAccount,
    }
});