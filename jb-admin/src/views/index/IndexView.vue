<template>
  <div class="view index-view flex">
    <div class="content pr-10">
      <div class="banner card">
        <div class="card-content">JB ADMIN V3</div>
      </div>
      <div class="charts card mt-10">
        <div class="card-head flex">
          全局搜索
          <div class="spacer"></div>
          <div class="flex">
            <el-input
              v-model="searchParam"
              size="small"
              class="mr-10"
              style="width: 400px"
              placeholder="订单号"
            ></el-input>
            <el-button type="primary" size="small">查询</el-button>
          </div>
        </div>
        <div class="divider mb-10"></div>
        <div class="card-content flex"></div>
      </div>
      <div class="todo card mt-10">
        <div class="card-head">待办事项</div>
        <div class="card-content">
          <el-tabs v-model="activeTab" class="tabs" @tab-click="onTabClick">
            <el-tab-pane v-for="tab in todoTabs" :key="tab" :label="tab" :name="tab">
              <div class="todo-list">
                <el-checkbox-group v-model="todoList" v-if="todoList.length">
                  <el-checkbox v-for="item in todoList" :key="item" :label="item">{{
                    item
                  }}</el-checkbox>
                </el-checkbox-group>
                <el-empty v-else></el-empty>
              </div>
            </el-tab-pane>
          </el-tabs>
        </div>
      </div>
    </div>
    <div class="side">
      <div class="calendar card">
        <div class="card-head">工作日历</div>
        <vc-calendar
          ref="vCalendar"
          style="width: 100%"
          :attributes="calendarAttributes"
          borderless
          title-position="left"
          :show-iso-weeknumbers="true"
          :trim-weeks="true"
          timezone="Asia/Shanghai"
          :is-dark="isDark"
          color="grey"
        >
        </vc-calendar>
      </div>
      <log-card />
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, onMounted } from "vue";
import type { TabsPaneContext } from "element-plus";
import LogCard from "./components/LogCard.vue";
import { useDark } from '@vueuse/core'

const isDark = useDark()

const todoTabs = ["全部", "待办事项", "已办事项", "已完成事项"];
const searchParam = ref("");

const vCalendar = ref();

const todoList = ref([]);

const activeTab = ref("全部");


const calendarAttributes = ref([
  {
    key: "today",
    label: "今天",
    color: "red",
    highlight: {
      color: "blue",
      fillMode: "outline",
    },
    dates: new Date(),
  },
  {
    key: "notifications",
    borderless: true,
    color: "blue",
    titlePosition: "left",
    dot: "blue",
    dates: [new Date(2023, 11, 1), new Date(2023, 11, 2), new Date(2023, 11, 3)],
    popover: {
      label: "Notifications",
      visibility: "focus",
    },
  },
]);

function moveDateTo() {
  vCalendar.value = new Date();
}

function onTabClick(tab: TabsPaneContext, event: Event) {}

onMounted(() => {
  moveDateTo();
});
</script>

<style scoped lang="less">
.card {
  padding: 10px;
}

.index-view {
  .content {
    flex: 1;
    display: flex;
    flex-direction: column;

    .banner {
      flex: none;
      width: 100%;
      font-size: 36px;
      font-weight: bold;
      text-align: center;
      line-height: 90px;
    }

    .filter {
      flex: none;
    }

    .charts {
      flex-wrap: wrap;

      .line {
        height: 200px;
        width: 300px;
      }

      .pie {
        height: 200px;
        width: 200px;
        flex: 1;
      }
    }

    .todo {
      height: 300px;
      flex: 1;

      .card-content {
        overflow: hidden;
      }
    }
  }

  .side {
    width: 300px;
    flex: none;
    display: flex;
    flex-direction: column;

    .calendar {
    }

    .changes {
      flex: 1;
      height: 100px;
    }
  }
}
</style>
