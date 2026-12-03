<template>
    <div class="view dict">
        <div class="card">
            <div class="card-title">{{ title }}</div>
            <fs-crud ref="crudRef" v-bind="crudBinding"></fs-crud>
        </div>
    </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from "vue";
import { useFs } from "@fast-crud/fast-crud";
import createCrudOptions from "./crud";

const title = ref("字典管理");

const context: any = {};

const { crudRef, crudBinding, crudExpose } = useFs({ createCrudOptions, context });

onMounted(() => {
    crudExpose.doRefresh();
});

</script>

<style scoped lang="less">
.dict {
    width: 100%;
    height: 100%;

    .card {
        height: 100%
    }
}
</style>