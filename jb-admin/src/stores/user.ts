import { defineStore } from 'pinia';
import { computed, ref } from 'vue';
import util from '@/libs/util';
import { ElMessage } from 'element-plus';
import request from '@/plugin/request';
import router from '@/router';
import { useDictStore } from './dict';
import { usePageStore } from './page';

export interface User {
    token: string;
    username: string;
    _id: string;
    name: string;
    role: object;
    [key: string]: any;
}

export const useUserStore = defineStore("user", () => {
    const token = ref("");
    const username = ref("");
    const roles = ref("");
    const permissions = ref("");
    const userId = ref("");
    const userInfo = ref<User>({
        token: "",
        username: "ghost",
        _id: "ghost",
        name: "",
        role: {},
    });

    async function requestLogin(uname: string, pwd: string) {
        // 注意：Vite 注入的环境变量是字符串，直接用 `import.meta.env.VITE_APP_MOCK`
        // 判断的话，VITE_APP_MOCK=false 取到的是字符串 'false'，恒为真，mock 根本关不掉
        const isMock = import.meta.env.VITE_APP_MOCK === 'true' || import.meta.env.VITE_APP_MOCK === true;
        // mock login data
        let ret;
        let usedMock = false;
        if (isMock && uname === 'admin' && pwd === '123456') {
            usedMock = true;
            ret = {
                token: "1234567890",
                _id: "1234567890",
                username: "ghost",
                name: "ghost",
                roles: "admin",
                permissions: "admin",
            }
        } else {
            ret = await request({
                url: '/login',
                method: 'post',
                data: {
                    username: uname,
                    password: pwd,
                }
            });
        }
        return finishLogin(ret, usedMock);
    }

    function finishLogin(ret: Record<string, unknown>, usedMock = false, returnTo?: string) {
        token.value = ret.token as string;
        userId.value = ret._id as string;
        username.value = ret.username as string;
        roles.value = ret.roles as string;
        permissions.value = ret.permissions as string;
        userInfo.value = ret as unknown as User;

        util.cookies.set('token', token.value);
        util.cookies.set('userId', userId.value);
        util.cookies.set('username', username.value);
        util.cookies.set('roles', roles.value);
        util.cookies.set('permissions', permissions.value);
        util.cookies.set('userInfo', JSON.stringify(userInfo.value));
        usePageStore().openedLoad();

        // 只有真的走了 mock 分支才提示；走真实接口就必须初始化字典，
        // 否则 dictByType() 全空、「创建人」下拉也是空的
        if (usedMock) {
            ElMessage.success("登录成功 (模拟数据)");
        } else {
            useDictStore().initValues();
        }

        // route param
        const { redirect } = router.currentRoute.value.query;
        const target = returnTo ?? redirect;
        const route = typeof target === 'string' && /^\/(?![\/\\])/.test(target) ? target : '/';
        return router.replace(route);
    }

    function requestLogout() {
        token.value = "";
        username.value = "";
        roles.value = "";
        permissions.value = "";
        userInfo.value = {
            token: "",
            username: "ghost",
            _id: "ghost",
            name: "",
            role: {},
        }

        util.cookies.remove('token');
        util.cookies.remove('userId');
        util.cookies.remove('username');
        util.cookies.remove('roles');
        util.cookies.remove('permissions');
        util.cookies.remove('userInfo');

        router.replace('/login')
    }

    function load() {
        const isMock = import.meta.env.VITE_APP_MOCK === 'true' || import.meta.env.VITE_APP_MOCK === true;
        try {
            token.value = util.cookies.get('token') || '';
            userId.value = util.cookies.get('userId') || '';
            username.value = util.cookies.get('username') || '';
            roles.value = util.cookies.get('roles') || '';
            permissions.value = util.cookies.get('permissions') || '';
            
            if (!token.value) {
                return;
            }
            const userStr = util.cookies.get('userInfo');
            if (userStr) {
                userInfo.value = JSON.parse(userStr as string);
                if (isMock) {
                    console.log('load user from cookies (模拟数据)');
                } else {
                    useDictStore().initValues();
                }
            } else {
                requestLogout()
            }
        } catch (error) {
            console.log('load user error');
            console.log(error);
            requestLogout();
        }
    }

    /** 当前用户的角色名（对应后端 Role.name），未登录时为空串 */
    const role = computed(() => (userInfo.value?.role as unknown as string) || '');
    /** 按钮级权限的约定入口：v-if="userStore.isAdmin" */
    const isAdmin = computed(() => role.value === 'admin');

    return {
        token, username, roles, permissions, userInfo, role, isAdmin,
        requestLogin, finishLogin, requestLogout, load,
    };
});