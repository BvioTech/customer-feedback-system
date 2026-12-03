<template>
    <div class="view users-view">
        <div class="card">
            <div class="card-title">{{ title }}</div>
            <fs-crud ref="crudRef" v-bind="crudBinding">
            </fs-crud>
        </div>
    </div>
</template>
  
<script setup lang="ts">
import { ref, onMounted } from "vue";
import { usePageStore } from "@/stores/page";
import { useFs } from "@fast-crud/fast-crud";
import createCrudOptions from "./crud";
import { useRouter } from "vue-router";

const router = useRouter();

const pageStore = usePageStore();

const title = ref("用户列表");

const context: any = {
    router,
};

const { crudRef, crudBinding, crudExpose } = useFs({ createCrudOptions, context });

// 你可以调用此方法，重新初始化crud配置
// resetCrudOptions(options);

onMounted(() => {
    crudExpose.doRefresh();
});
</script>
  
<style scoped lang="less">
.users-view {
    width: 100%;
    height: 100%;

    .card {
        height: 100%;
    }
}
</style>
  