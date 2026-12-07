// 由 tools/build-ticket.mjs 生成，请勿手改。
window.__CHAIN_FIXTURES__ = {
  "sample": {
    "schema": "bushing-chain-input/v1",
    "sampleId": "BUSH-CHAIN-BASE-01",
    "title": "轴套封闭尺寸链 · 基准可重复样例",
    "units": "mm",
    "description": "带封闭尺寸链的轴套轴向剖视图。四个基准面 A/C/D/B 依次为左端面、内孔台阶面、径向油孔中心平面、右端面；三个给定独立尺寸 R1/R2/R3 构造第四项封闭量 C0（轴套总长 40）。所有尺寸显示均按特征 ID 引用模型特征，重开此输入得到完全相同的闭合残差 0.00。",
    "convention": "epsilon = closure.value - sum(sign * ring.value)；几何残差 = 封闭环实测跨度 - sum(sign * 组成环实测跨度)",
    "view": {
      "xMin": -11,
      "xMax": 51,
      "yMin": -27,
      "yMax": 40
    },
    "bushing": {
      "length": 40,
      "axisY": 0,
      "mainOuterRadius": 14,
      "flange": {
        "x0": 0,
        "x1": 6,
        "radius": 18
      },
      "bore": {
        "leftRadius": 10,
        "leftEndX": 16,
        "rightRadius": 7
      },
      "oilHoles": [
        {
          "featureId": "F-HOLE-OIL-1",
          "diameter": 4
        }
      ],
      "grooves": []
    },
    "features": [
      {
        "id": "F-FACE-L",
        "kind": "face-plane",
        "name": "左端面",
        "datum": "A",
        "stable": true,
        "intermediate": false,
        "x": 0,
        "role": "closure-end"
      },
      {
        "id": "F-SHOULDER",
        "kind": "face-plane",
        "name": "内孔台阶面",
        "datum": "C",
        "stable": true,
        "intermediate": true,
        "x": 16,
        "role": "chain-node"
      },
      {
        "id": "F-HOLE-OIL-1",
        "kind": "hole-axis-plane",
        "name": "径向油孔 Φ4",
        "datum": "D",
        "stable": false,
        "intermediate": true,
        "x": 26,
        "holeDiameter": 4,
        "role": "chain-node"
      },
      {
        "id": "F-FACE-R",
        "kind": "face-plane",
        "name": "右端面",
        "datum": "B",
        "stable": true,
        "intermediate": false,
        "x": 40,
        "role": "closure-end"
      }
    ],
    "datumPlaneIds": [
      "F-FACE-L",
      "F-SHOULDER",
      "F-HOLE-OIL-1",
      "F-FACE-R"
    ],
    "chain": {
      "id": "CH-BUSH-01",
      "name": "轴套轴向封闭尺寸链",
      "closure": {
        "id": "C0",
        "label": "封闭环 · 轴套总长",
        "endpointIds": [
          "F-FACE-L",
          "F-FACE-R"
        ],
        "value": 40,
        "tolerance": {
          "plus": 0.2,
          "minus": 0.2
        }
      },
      "rings": [
        {
          "id": "R1",
          "label": "A→C 左端面到台阶面",
          "endpointIds": [
            "F-FACE-L",
            "F-SHOULDER"
          ],
          "value": 16,
          "sign": 1,
          "tolerance": 0.1
        },
        {
          "id": "R2",
          "label": "C→D 台阶面到油孔中心",
          "endpointIds": [
            "F-SHOULDER",
            "F-HOLE-OIL-1"
          ],
          "value": 10,
          "sign": 1,
          "tolerance": 0.1
        },
        {
          "id": "R3",
          "label": "D→B 油孔中心到右端面",
          "endpointIds": [
            "F-HOLE-OIL-1",
            "F-FACE-R"
          ],
          "value": 14,
          "sign": 1,
          "tolerance": 0.1
        }
      ],
      "replaced": []
    },
    "drivenDimensions": [
      {
        "id": "DA",
        "label": "从动尺寸甲 · 左端面→油孔中心",
        "endpointIds": [
          "F-FACE-L",
          "F-HOLE-OIL-1"
        ],
        "path": [
          {
            "ringId": "R1",
            "sign": 1
          },
          {
            "ringId": "R2",
            "sign": 1
          }
        ],
        "expectedBeforeReplacement": 26,
        "tolerance": 0.2
      },
      {
        "id": "DB",
        "label": "从动尺寸乙 · 油孔中心→右端面",
        "endpointIds": [
          "F-HOLE-OIL-1",
          "F-FACE-R"
        ],
        "path": [
          {
            "ringId": "R3",
            "sign": 1
          }
        ],
        "expectedBeforeReplacement": 14,
        "tolerance": 0.2
      }
    ],
    "workbenchScenarios": {
      "stableRebind": {
        "id": "SC-REBIND-STABLE",
        "label": "替换约束项：台阶面按稳定基准重建",
        "oldFeatureId": "F-SHOULDER",
        "replacementFeature": {
          "id": "F-SHOULDER-NEW",
          "kind": "face-plane",
          "name": "内孔台阶面",
          "datum": "C",
          "stable": true,
          "intermediate": true,
          "x": 16,
          "note": "同一稳定基准代号 C 重建，坐标与原面一致"
        },
        "expect": {
          "afterReplace": "LOST",
          "strategy": "stable-datum",
          "rebind": "F-SHOULDER-NEW",
          "epsilon": 0
        }
      },
      "sameNameHole": {
        "id": "SC-SAMENAME-HOLE",
        "label": "替换测试：油孔被同名新孔取代",
        "oldFeatureId": "F-HOLE-OIL-1",
        "replacementFeature": {
          "id": "F-HOLE-OIL-2",
          "kind": "hole-axis-plane",
          "name": "径向油孔 Φ4",
          "datum": "D2",
          "stable": false,
          "intermediate": true,
          "x": 33,
          "holeDiameter": 4,
          "note": "显示名称相同，但特征 ID 不同、轴向位置 33（原 26）"
        },
        "expect": {
          "autoRebind": false,
          "afterReplaceRefStatus": "LOST",
          "nearestDistanceMm": 7,
          "naiveNameRebind": {
            "R2_measured": 17,
            "R3_measured": 7,
            "R2_deviation": 7,
            "R3_deviation": -7,
            "guard": "WRONG_BINDING"
          }
        }
      },
      "segmentReplace": {
        "id": "SC-SEGMENT-REPLACE",
        "label": "替换闭链段：R2 改为 台阶面→环槽侧面",
        "oldRingId": "R2",
        "newFeature": {
          "id": "F-GROOVE-SIDE",
          "kind": "face-plane",
          "name": "环槽侧面",
          "datum": "G",
          "stable": false,
          "intermediate": true,
          "x": 22,
          "note": "新切环槽的左侧面，槽口 x=22..24，槽深 2"
        },
        "groove": {
          "x0": 22,
          "x1": 24,
          "depth": 2,
          "referenceFeatureId": "F-GROOVE-SIDE"
        },
        "newRing": {
          "id": "R2N",
          "label": "C→G 台阶面到环槽侧面（替换段）",
          "endpointIds": [
            "F-SHOULDER",
            "F-GROOVE-SIDE"
          ],
          "value": 6,
          "sign": 1,
          "tolerance": 0.1,
          "replaces": "R2"
        },
        "expect": {
          "epsilonInput": 4,
          "epsilonGeometry": 4,
          "uncoveredGapMm": 4,
          "releasedDriven": "DA",
          "heldDriven": "DB"
        }
      }
    },
    "expected": {
      "baselineInputResidual": 0,
      "baselineGeometryResidual": 0,
      "constructedClosure": 40,
      "planeX": {
        "F-FACE-L": 0,
        "F-SHOULDER": 16,
        "F-HOLE-OIL-1": 26,
        "F-FACE-R": 40
      }
    }
  },
  "variant": {
    "schema": "bushing-chain-input/v1",
    "sampleId": "BUSH-CHAIN-VARIANT-01",
    "variantOf": "BUSH-CHAIN-BASE-01",
    "title": "轴套封闭尺寸链 · 输入副本情形 B（R2 改动 +2）",
    "units": "mm",
    "description": "基准样例的输入副本：仅把独立尺寸 R2（台阶面→油孔中心）由 10 改为 12，模型特征坐标与引用保持不变。三个独立尺寸构造的闭合量变为 16+12+14=42，而封闭环 C0 仍为 40，故输入闭合残差 epsilon=40-42=-2.00；改动量 Δ=+2 与残差变化 Δepsilon=-2 符号相反，可用于核对增环符号。",
    "convention": "epsilon = closure.value - sum(sign * ring.value)；几何残差 = 封闭环实测跨度 - sum(sign * 组成环实测跨度)",
    "changeLog": [
      {
        "ringId": "R2",
        "field": "value",
        "from": 10,
        "to": 12,
        "delta": 2,
        "reason": "输入副本试算：核对改动一项后的符号"
      }
    ],
    "view": {
      "xMin": -11,
      "xMax": 51,
      "yMin": -27,
      "yMax": 40
    },
    "bushing": {
      "length": 40,
      "axisY": 0,
      "mainOuterRadius": 14,
      "flange": {
        "x0": 0,
        "x1": 6,
        "radius": 18
      },
      "bore": {
        "leftRadius": 10,
        "leftEndX": 16,
        "rightRadius": 7
      },
      "oilHoles": [
        {
          "featureId": "F-HOLE-OIL-1",
          "diameter": 4
        }
      ],
      "grooves": []
    },
    "features": [
      {
        "id": "F-FACE-L",
        "kind": "face-plane",
        "name": "左端面",
        "datum": "A",
        "stable": true,
        "intermediate": false,
        "x": 0,
        "role": "closure-end"
      },
      {
        "id": "F-SHOULDER",
        "kind": "face-plane",
        "name": "内孔台阶面",
        "datum": "C",
        "stable": true,
        "intermediate": true,
        "x": 16,
        "role": "chain-node"
      },
      {
        "id": "F-HOLE-OIL-1",
        "kind": "hole-axis-plane",
        "name": "径向油孔 Φ4",
        "datum": "D",
        "stable": false,
        "intermediate": true,
        "x": 26,
        "holeDiameter": 4,
        "role": "chain-node"
      },
      {
        "id": "F-FACE-R",
        "kind": "face-plane",
        "name": "右端面",
        "datum": "B",
        "stable": true,
        "intermediate": false,
        "x": 40,
        "role": "closure-end"
      }
    ],
    "datumPlaneIds": [
      "F-FACE-L",
      "F-SHOULDER",
      "F-HOLE-OIL-1",
      "F-FACE-R"
    ],
    "chain": {
      "id": "CH-BUSH-01",
      "name": "轴套轴向封闭尺寸链（输入副本 B）",
      "closure": {
        "id": "C0",
        "label": "封闭环 · 轴套总长",
        "endpointIds": [
          "F-FACE-L",
          "F-FACE-R"
        ],
        "value": 40,
        "tolerance": {
          "plus": 0.2,
          "minus": 0.2
        }
      },
      "rings": [
        {
          "id": "R1",
          "label": "A→C 左端面到台阶面",
          "endpointIds": [
            "F-FACE-L",
            "F-SHOULDER"
          ],
          "value": 16,
          "sign": 1,
          "tolerance": 0.1
        },
        {
          "id": "R2",
          "label": "C→D 台阶面到油孔中心",
          "endpointIds": [
            "F-SHOULDER",
            "F-HOLE-OIL-1"
          ],
          "value": 12,
          "sign": 1,
          "tolerance": 0.1
        },
        {
          "id": "R3",
          "label": "D→B 油孔中心到右端面",
          "endpointIds": [
            "F-HOLE-OIL-1",
            "F-FACE-R"
          ],
          "value": 14,
          "sign": 1,
          "tolerance": 0.1
        }
      ],
      "replaced": []
    },
    "drivenDimensions": [
      {
        "id": "DA",
        "label": "从动尺寸甲 · 左端面→油孔中心",
        "endpointIds": [
          "F-FACE-L",
          "F-HOLE-OIL-1"
        ],
        "path": [
          {
            "ringId": "R1",
            "sign": 1
          },
          {
            "ringId": "R2",
            "sign": 1
          }
        ],
        "expectedBeforeReplacement": 26,
        "tolerance": 0.2
      },
      {
        "id": "DB",
        "label": "从动尺寸乙 · 油孔中心→右端面",
        "endpointIds": [
          "F-HOLE-OIL-1",
          "F-FACE-R"
        ],
        "path": [
          {
            "ringId": "R3",
            "sign": 1
          }
        ],
        "expectedBeforeReplacement": 14,
        "tolerance": 0.2
      }
    ],
    "workbenchScenarios": {
      "stableRebind": {
        "id": "SC-REBIND-STABLE",
        "label": "替换约束项：台阶面按稳定基准重建",
        "oldFeatureId": "F-SHOULDER",
        "replacementFeature": {
          "id": "F-SHOULDER-NEW",
          "kind": "face-plane",
          "name": "内孔台阶面",
          "datum": "C",
          "stable": true,
          "intermediate": true,
          "x": 16,
          "note": "同一稳定基准代号 C 重建，坐标与原面一致"
        },
        "expect": {
          "afterReplace": "LOST",
          "strategy": "stable-datum",
          "rebind": "F-SHOULDER-NEW",
          "epsilon": 0
        }
      },
      "sameNameHole": {
        "id": "SC-SAMENAME-HOLE",
        "label": "替换测试：油孔被同名新孔取代",
        "oldFeatureId": "F-HOLE-OIL-1",
        "replacementFeature": {
          "id": "F-HOLE-OIL-2",
          "kind": "hole-axis-plane",
          "name": "径向油孔 Φ4",
          "datum": "D2",
          "stable": false,
          "intermediate": true,
          "x": 33,
          "holeDiameter": 4,
          "note": "显示名称相同，但特征 ID 不同、轴向位置 33（原 26）"
        },
        "expect": {
          "autoRebind": false,
          "afterReplaceRefStatus": "LOST",
          "nearestDistanceMm": 7,
          "naiveNameRebind": {
            "R2_measured": 17,
            "R3_measured": 7,
            "R2_deviation": 7,
            "R3_deviation": -7,
            "guard": "WRONG_BINDING"
          }
        }
      },
      "segmentReplace": {
        "id": "SC-SEGMENT-REPLACE",
        "label": "替换闭链段：R2 改为 台阶面→环槽侧面",
        "oldRingId": "R2",
        "newFeature": {
          "id": "F-GROOVE-SIDE",
          "kind": "face-plane",
          "name": "环槽侧面",
          "datum": "G",
          "stable": false,
          "intermediate": true,
          "x": 22,
          "note": "新切环槽的左侧面，槽口 x=22..24，槽深 2"
        },
        "groove": {
          "x0": 22,
          "x1": 24,
          "depth": 2,
          "referenceFeatureId": "F-GROOVE-SIDE"
        },
        "newRing": {
          "id": "R2N",
          "label": "C→G 台阶面到环槽侧面（替换段）",
          "endpointIds": [
            "F-SHOULDER",
            "F-GROOVE-SIDE"
          ],
          "value": 6,
          "sign": 1,
          "tolerance": 0.1,
          "replaces": "R2"
        },
        "expect": {
          "epsilonInput": 4,
          "epsilonGeometry": 4,
          "uncoveredGapMm": 4,
          "releasedDriven": "DA",
          "heldDriven": "DB"
        }
      }
    },
    "expected": {
      "baselineInputResidual": -2,
      "baselineGeometryResidual": 0,
      "constructedClosure": 42,
      "planeX": {
        "F-FACE-L": 0,
        "F-SHOULDER": 16,
        "F-HOLE-OIL-1": 26,
        "F-FACE-R": 40
      }
    }
  },
  "commission": {
    "schema": "fit-shim-commission/v1",
    "commissionId": "COMM-SHIM-ACCEPT-01",
    "ticketId": "TICKET-SHIM-20261207-01",
    "title": "修配垫片的验收票",
    "deliverableTo": "技术插画师",
    "issuedDate": "2026-12-07",
    "units": "mm",
    "planAsOf": "2026-12-07T20:00:00+08:00",
    "sourceChainInputs": [
      "inputs/bushing_chain.sample.json",
      "inputs/bushing_chain.variant.json"
    ],
    "acceptance": {
      "quantityId": "GAP-REASSY",
      "quantityLabel": "装回去的余隙",
      "spec": {
        "min": 0.1,
        "max": 0.5,
        "nominal": 0.3,
        "toleranceNote": "轴向端余隙验收带（修配垫片后）"
      },
      "comparison": {
        "preQuantityId": "GAP-PRE",
        "preLabel": "拆前余隙",
        "compareToleranceMm": 0.02,
        "rule": "只有同一基准帧（A/B 稳定封闭端 + C 稳定基准面）下测得的装回余隙才允许与拆前余隙比较"
      }
    },
    "assembly": {
      "note": "修配垫片位于轴套左端面 A(F-FACE-L@x=0) 与箱体垫片座面 F-HOUSE-SEAT 之间；箱体端盖定位面 F-COVER-FACE 位于轴套右端面 B(F-FACE-R@x=40) 外侧。坐标沿用轴套输入视图 xMin=-11..xMax=51。",
      "housingSpan": {
        "id": "H-HOUSE",
        "label": "箱体定位跨度：垫片座面 → 端盖定位面",
        "sourceEndpointIds": [
          "F-HOUSE-SEAT",
          "F-COVER-FACE"
        ],
        "xSeat": -9.9,
        "xCover": 40.3,
        "value": 50.2,
        "sign": 1,
        "stableAcrossTeardown": true
      },
      "bushingLengthRing": {
        "id": "L-BUSH",
        "label": "轴套总长（CH-BUSH-01 封闭环 C0 的几何实测）",
        "sourceEndpointIds": [
          "F-FACE-L",
          "F-FACE-R"
        ],
        "value": 40,
        "sign": -1,
        "basis": "两份链输入的几何残差均为 0，平面坐标 A=0、B=40 未随替换场景改变"
      },
      "shimStackBefore": {
        "id": "S-SHIM-BEFORE",
        "label": "拆前在位修配垫片组厚度（旧验收票记录）",
        "value": 9.9,
        "sign": -1,
        "leaves": [
          {
            "leafId": "SHIM-L50",
            "thickness": 5,
            "label": "垫料片 5.00"
          },
          {
            "leafId": "SHIM-L30",
            "thickness": 3,
            "label": "垫料片 3.00"
          },
          {
            "leafId": "SHIM-L10",
            "thickness": 1,
            "label": "垫料片 1.00"
          },
          {
            "leafId": "SHIM-L90",
            "thickness": 0.9,
            "label": "垫料片 0.90"
          }
        ],
        "recordedGapBefore": 0.3
      },
      "shimStackAfter": {
        "id": "S-SHIM-AFTER",
        "label": "装回时选用的同一组修配垫片（复核算厚不变）",
        "value": 9.9,
        "sign": -1,
        "leaves": [
          {
            "leafId": "SHIM-L50",
            "thickness": 5,
            "label": "垫料片 5.00"
          },
          {
            "leafId": "SHIM-L30",
            "thickness": 3,
            "label": "垫料片 3.00"
          },
          {
            "leafId": "SHIM-L10",
            "thickness": 1,
            "label": "垫料片 1.00"
          },
          {
            "leafId": "SHIM-L90",
            "thickness": 0.9,
            "label": "垫料片 0.90"
          }
        ]
      },
      "lastShimLeaf": {
        "leafId": "SHIM-L05",
        "thickness": 0.5,
        "label": "最后一片垫料",
        "disposition": "RESERVED_FOR_DELIVERY",
        "note": "库存最后一片 0.50 垫料不投入本次装回，随验收票交件包留给装配者作最终微调"
      }
    },
    "checkpoint": {
      "id": "CP-SURFACE-DATUM",
      "label": "表面仍是基准",
      "featureId": "F-SHOULDER",
      "datum": "C",
      "remainingSupplementaryEvidence": 1,
      "options": [
        {
          "id": "REMEASURE_DATUM_SURFACE",
          "label": "复测基准面",
          "party": "复测方",
          "consumesEvidence": 1,
          "remeasureCycleHours": 20,
          "handoffHours": 2,
          "consequence": "消耗最后一次补证，复测周期挤占后件工期，下一件将晚交"
        },
        {
          "id": "KEEP_LAST_SHIM_AND_DELIVER",
          "label": "留最后一片垫料给交件",
          "party": "交件方",
          "consumesEvidence": 0,
          "checkpointDurationHours": 0.5,
          "consequence": "稳定基准复绑证据已充分（同代号 C、同坐标 x=16、epsilon=0），程序先行决定不再补证，保留最后一片垫料随件交付"
        }
      ],
      "policy": "PROGRAM_DECIDES_FIRST_AT_CHECKPOINT",
      "rule": "在「表面仍是基准」节点由程序先行作决定；当稳定基准复绑证据充分且多查一次会使后件越过交付期限时，选择 KEEP_LAST_SHIM_AND_DELIVER，不消耗最后一次补证"
    },
    "schedule": {
      "items": [
        {
          "id": "T-SURFACE-DATUM",
          "label": "「表面仍是基准」核查与补证决定",
          "kind": "checkpoint",
          "deadlineBefore": "2026-12-08T18:00:00+08:00",
          "plannedDurationHours": 0.5
        },
        {
          "id": "T-NEXT-DELIVERY",
          "label": "后件：技术插画师装配者视角核对图 + 验收票交件（含最后一片垫料）",
          "kind": "delivery",
          "deadlineBefore": "2026-12-09T12:00:00+08:00",
          "plannedDurationHours": 20
        }
      ],
      "extraCheckDelayHours": 22,
      "swapInstruction": "交换「表面仍是基准」与后件的交付期限"
    },
    "illustratorHandover": {
      "audience": "技术插画师",
      "viewMode": "assembler",
      "viewLabel": "装配者视角（自垫片侧沿轴线看向轴套）",
      "checkInstruction": "借装配者的视角核对实物：重点核对垫片环、法兰端面 A、内孔台阶面 C 与油孔/环槽位置",
      "projectionToggle": {
        "testId": "toggle-surface-datum-projection",
        "targetProjectionId": "PROJ-SURFACE-C",
        "label": "单独停用「表面仍是基准」用到的零件投影",
        "effect": "仅隐藏内孔台阶面 C 的投影组（含 C 基准符号），箱体、垫片、轴套本体、油孔等其余投影保持显示"
      },
      "graphicalEntry": {
        "actionId": "event-datum-removed-with-part",
        "label": "基准随件拆走",
        "entry": "web/index.html 图形工作台工具栏"
      }
    }
  }
};
